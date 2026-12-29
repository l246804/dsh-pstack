import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { load } from "js-yaml";

export interface SkillDocument {
  path: string;
  text: string;
}

export interface SkillMention {
  path: string;
  line: number;
  text: string;
  kind: "mention" | "principle-title";
}

export interface ManualSkillsReview {
  routingDigest: string;
  indirect: readonly { from: string; to: string; reason: string }[];
  accepted: Readonly<Record<string, string>>;
  rejected: Readonly<Record<string, string>>;
}

export interface ScreenDecision {
  decision: "exclude" | "review";
  reason: string;
}

export interface ScreenedSkill {
  name: string;
  description: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
  potetoModeMentions: SkillMention[];
  screen: ScreenDecision;
}

export interface ScreenReport {
  skills: ScreenedSkill[];
  warnings: string[];
}

export interface ManualEntry {
  name: string;
  description: string;
}

export type MenuDecision = "accepted" | "rejected" | "unreviewed";

export interface AuditedSkill {
  name: string;
  description: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
  potetoModeMentions: SkillMention[];
  indirectEvidence: SkillMention[];
  menuDecision: MenuDecision;
  reason: string | undefined;
}

export interface AuditReport {
  routingDigest: string;
  skills: AuditedSkill[];
  errors: string[];
}

interface ParsedSkill {
  name: string;
  description: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
}

const WORKFLOW_SKILL = "poteto-mode";
const WORKFLOW_PREFIX = `${WORKFLOW_SKILL}/`;

export function readSkillDocuments(directory: string): SkillDocument[] {
  const walk = (relative: string): SkillDocument[] =>
    readdirSync(join(directory, relative), { withFileTypes: true }).flatMap((entry) => {
      const path = posix.join(relative, entry.name);
      return entry.isDirectory()
        ? walk(path)
        : path.endsWith(".md")
          ? [{ path, text: readFileSync(join(directory, path), "utf8") }]
          : [];
    });
  return walk("").sort((a, b) => a.path.localeCompare(b.path, "en"));
}

/** Read skill documents with pstack's release overrides applied. */
export function readSkillDocumentsWithOverrides(
  directory: string,
  overridesDirectory: string,
): SkillDocument[] {
  const documents = new Map(readSkillDocuments(directory).map((doc) => [doc.path, doc]));
  for (const doc of readSkillDocuments(overridesDirectory)) documents.set(doc.path, doc);
  return [...documents.values()].sort((a, b) => a.path.localeCompare(b.path, "en"));
}

function parseSkillSources(documents: readonly SkillDocument[]): ParsedSkill[] {
  return documents
    .filter((doc) => /^[^/]+\/SKILL\.md$/u.test(doc.path))
    .map((doc) => {
      const frontmatter = doc.text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u)?.[1];
      const meta = load(frontmatter ?? "") as {
        name?: string;
        description?: string;
        "user-invocable"?: boolean;
        "disable-model-invocation"?: boolean;
      } | null;
      const name = doc.path.split("/")[0]!;
      if (meta?.name !== name || typeof meta.description !== "string") {
        throw new Error(`${doc.path}: expected matching name and description in frontmatter`);
      }
      return {
        name,
        description: meta.description,
        userInvocable: meta["user-invocable"] !== false,
        disableModelInvocation: meta["disable-model-invocation"] === true,
      };
    });
}

function collectSkillMentions(
  documents: readonly SkillDocument[],
  skills: readonly ParsedSkill[],
): { mentions: Map<string, SkillMention[]>; errors: string[] } {
  const mentions = new Map(skills.map((skill) => [skill.name, [] as SkillMention[]]));
  const byName = new Map(skills.map((skill) => [skill.name, skill]));
  const errors: string[] = [];
  for (const doc of documents) {
    const lines = doc.text.split(/\r?\n/u);
    const headerEnd = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
    let principles = false;
    lines.forEach((text, index) => {
      if (index <= headerEnd) return;
      if (text.startsWith("## ")) principles = text === "## Principles";
      for (const skill of skills) {
        const name = skill.name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
        const pattern = new RegExp(
          `\\*\\*${name}\\*\\*|(?<![\\w-])/${name}(?![\\w-])|\x60${name}\x60`,
          "u",
        );
        if (pattern.test(text)) {
          mentions
            .get(skill.name)!
            .push({ path: doc.path, line: index + 1, text, kind: "mention" });
        }
      }
      if (doc.path !== `${WORKFLOW_PREFIX}SKILL.md` || !principles) return;
      const title = /^- \*\*([^*]+)\*\*/u.exec(text)?.[1];
      if (!title) return;
      const name =
        /\*\*(principle-[a-z-]+)\*\*/u.exec(text)?.[1] ??
        `principle-${title
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/gu, "")
          .trim()
          .replace(/\s+/gu, "-")}`;
      if (!byName.has(name)) errors.push(`Unknown principle title mapping: ${title} → ${name}`);
      else if (
        !mentions.get(name)!.some((ref) => ref.path === doc.path && ref.line === index + 1)
      ) {
        mentions
          .get(name)!
          .push({ path: doc.path, line: index + 1, text, kind: "principle-title" });
      }
    });
  }
  return { mentions, errors };
}

/** Hash the routing sources: poteto-mode docs plus the docs of reviewed indirect sources. */
function computeRoutingDigest(
  documents: readonly SkillDocument[],
  indirectFrom: readonly string[],
): string {
  const routingSources = documents.filter(
    (doc) =>
      doc.path.startsWith(WORKFLOW_PREFIX) ||
      indirectFrom.some((from) => doc.path.startsWith(`${from}/`)),
  );
  return createHash("sha256")
    .update(
      JSON.stringify(routingSources.map(({ path, text }) => [path, text.replace(/\r\n/gu, "\n")])),
    )
    .digest("hex");
}

function screenDecision(
  skill: ParsedSkill,
  potetoModeMentions: readonly SkillMention[],
): ScreenDecision {
  if (!skill.userInvocable) {
    return {
      decision: "exclude",
      reason: "frontmatter 设置 user-invocable: false，用户无法手动调用。",
    };
  }
  if (skill.name.startsWith("principle-")) {
    return {
      decision: "exclude",
      reason: "poteto-mode 的 Principles 列表按需加载的原则条款，不是独立的用户命令。",
    };
  }
  if (potetoModeMentions.length === 0) {
    return {
      decision: "review",
      reason: "未在 poteto-mode/ 下提及（0 次）；请阅读技能正文，判断它是否为独立的用户操作。",
    };
  }
  const first = potetoModeMentions[0]!;
  return {
    decision: "review",
    reason: `在 poteto-mode/ 下提及 ${potetoModeMentions.length} 次（首处 ${first.path}:${first.line}）；请阅读技能正文，判断它是工作流内部步骤还是也可独立发起的用户操作。`,
  };
}

/** Pre-screen bundled skills from objective facts without reading any review record. */
export function screenSkills(documents: readonly SkillDocument[]): ScreenReport {
  const skills = parseSkillSources(documents);
  const { mentions, errors: warnings } = collectSkillMentions(documents, skills);
  return {
    skills: skills.map((skill) => {
      const potetoModeMentions = (mentions.get(skill.name) ?? []).filter((ref) =>
        ref.path.startsWith(WORKFLOW_PREFIX),
      );
      return { ...skill, potetoModeMentions, screen: screenDecision(skill, potetoModeMentions) };
    }),
    warnings,
  };
}

export function auditManualSkills(
  documents: readonly SkillDocument[],
  review: ManualSkillsReview,
  manual: readonly ManualEntry[],
): AuditReport {
  const errors: string[] = [];
  const skills = parseSkillSources(documents);
  const { mentions, errors: mentionErrors } = collectSkillMentions(documents, skills);
  errors.push(...mentionErrors);
  const byName = new Map(skills.map((skill) => [skill.name, skill]));
  const potetoModeMentions = (name: string): SkillMention[] =>
    (mentions.get(name) ?? []).filter((ref) => ref.path.startsWith(WORKFLOW_PREFIX));

  const routingDigest = computeRoutingDigest(
    documents,
    review.indirect.map((edge) => edge.from),
  );
  if (routingDigest !== review.routingDigest) {
    errors.push(
      "Workflow sources changed. Review routing and menu decisions before updating routingDigest in scripts/manual-skills.review.json; use the Routing digest line printed at the end of the audit report.",
    );
  }

  const indirectEvidence = new Map<string, SkillMention[]>();
  for (const edge of review.indirect) {
    const evidence = (mentions.get(edge.to) ?? []).filter((ref) =>
      ref.path.startsWith(`${edge.from}/`),
    );
    indirectEvidence.set(edge.to, [...(indirectEvidence.get(edge.to) ?? []), ...evidence]);
    if (!potetoModeMentions(edge.from).length || evidence.length === 0 || !edge.reason.trim()) {
      errors.push(
        `Indirect route needs reachable source, reference and reason: ${edge.from} → ${edge.to}`,
      );
    }
  }

  for (const [name, reason] of Object.entries(review.accepted)) {
    if (!byName.has(name)) {
      errors.push(
        `Accepted skill ${name} is not a bundled skill; remove it from scripts/manual-skills.review.json`,
      );
    } else if (!reason.trim()) {
      errors.push(`${name}: add an accepted reason in scripts/manual-skills.review.json`);
    }
  }
  for (const [name, reason] of Object.entries(review.rejected)) {
    if (!byName.has(name)) {
      errors.push(
        `Rejected skill ${name} is not a bundled skill; remove it from scripts/manual-skills.review.json`,
      );
    } else if (!reason.trim()) {
      errors.push(`${name}: add a rejected reason in scripts/manual-skills.review.json`);
    }
  }
  for (const name of Object.keys(review.accepted)) {
    if (Object.hasOwn(review.rejected, name)) {
      errors.push(
        `${name}: cannot be in both accepted and rejected in scripts/manual-skills.review.json`,
      );
    }
  }
  for (const skill of skills) {
    if (
      !Object.hasOwn(review.accepted, skill.name) &&
      !Object.hasOwn(review.rejected, skill.name)
    ) {
      errors.push(
        `${skill.name}: missing menu review decision; add it to accepted or rejected in scripts/manual-skills.review.json`,
      );
    }
  }

  const selected = new Map(manual.map((skill) => [skill.name, skill]));
  if (selected.size !== manual.length) errors.push("Duplicate manual skill entries");
  for (const entry of manual) {
    const skill = byName.get(entry.name);
    if (!skill) errors.push(`Manual skill removed or renamed: ${entry.name}`);
    else {
      if (entry.description !== skill.description)
        errors.push(
          `${entry.name}: upstream description changed. Review translations, title and group before updating catalogue.ts.`,
        );
      if (!skill.userInvocable)
        errors.push(
          `${entry.name}: user-invocable: false cannot stay in the manual picker; remove it from src/client/skills/catalogue.ts or restore user-invocable.`,
        );
    }
  }
  const acceptedNames = new Set(Object.keys(review.accepted));
  for (const entry of manual) {
    if (!acceptedNames.has(entry.name)) {
      errors.push(
        `${entry.name}: in src/client/skills/catalogue.ts but not in accepted of scripts/manual-skills.review.json`,
      );
    }
  }
  for (const name of acceptedNames) {
    if (!selected.has(name)) {
      errors.push(
        `${name}: in accepted of scripts/manual-skills.review.json but missing from src/client/skills/catalogue.ts`,
      );
    }
  }

  const rows = skills.map((skill) => {
    const menuDecision: MenuDecision = Object.hasOwn(review.accepted, skill.name)
      ? "accepted"
      : Object.hasOwn(review.rejected, skill.name)
        ? "rejected"
        : "unreviewed";
    const reason =
      menuDecision === "accepted"
        ? review.accepted[skill.name]
        : menuDecision === "rejected"
          ? review.rejected[skill.name]
          : undefined;
    return {
      ...skill,
      potetoModeMentions: potetoModeMentions(skill.name),
      indirectEvidence: indirectEvidence.get(skill.name) ?? [],
      menuDecision,
      reason,
    };
  });
  return { routingDigest, skills: rows, errors };
}
