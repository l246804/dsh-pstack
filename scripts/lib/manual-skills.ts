import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { load } from "js-yaml";

export interface SkillDocument {
  path: string;
  text: string;
}

export interface CoverageReview {
  routingDigest: string;
  indirect: readonly { from: string; to: string; reason: string }[];
  excluded: Readonly<Record<string, string>>;
  described: readonly { name: string; reason: string }[];
  manual: readonly { name: string; reason: string }[];
}

interface Mention {
  path: string;
  line: number;
  text: string;
  kind: "mention" | "principle-title";
}

interface ManualEntry {
  name: string;
  description: string;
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

export function auditManualSkills(
  documents: readonly SkillDocument[],
  review: CoverageReview,
  manual: readonly ManualEntry[],
) {
  const errors: string[] = [];
  const sources = documents.filter((doc) => /^[^/]+\/SKILL\.md$/u.test(doc.path));
  const skills = sources.map((doc) => {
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
      mentions: [] as Mention[],
    };
  });
  const byName = new Map(skills.map((skill) => [skill.name, skill]));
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
          skill.mentions.push({ path: doc.path, line: index + 1, text, kind: "mention" });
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
      const skill = byName.get(name);
      if (!skill) errors.push(`Unknown principle title mapping: ${title} → ${name}`);
      else if (!skill.mentions.some((ref) => ref.path === doc.path && ref.line === index + 1)) {
        skill.mentions.push({ path: doc.path, line: index + 1, text, kind: "principle-title" });
      }
    });
  }

  const routingSources = documents.filter(
    (doc) =>
      doc.path.startsWith(WORKFLOW_PREFIX) ||
      review.indirect.some((edge) => doc.path.startsWith(`${edge.from}/`)),
  );
  const routingDigest = createHash("sha256")
    .update(
      JSON.stringify(routingSources.map(({ path, text }) => [path, text.replace(/\r\n/gu, "\n")])),
    )
    .digest("hex");
  if (routingDigest !== review.routingDigest) {
    errors.push(
      "Workflow sources changed. Review routing and exclusions before updating routingDigest in scripts/manual-skills.review.json; inspect the --json report for current evidence.",
    );
  }

  const describedNames = new Set(review.described.map((entry) => entry.name));
  const workflow = new Map(
    skills.map((skill) => [
      skill.name,
      skill.mentions.filter(
        (ref) =>
          ref.path.startsWith(WORKFLOW_PREFIX) &&
          !(skill.name in review.excluded) &&
          !describedNames.has(skill.name),
      ),
    ]),
  );
  for (const edge of review.indirect) {
    const evidence =
      byName.get(edge.to)?.mentions.filter((ref) => ref.path.startsWith(`${edge.from}/`)) ?? [];
    if (!workflow.get(edge.from)?.length || evidence.length === 0 || !edge.reason.trim()) {
      errors.push(
        `Indirect route needs reachable source, reference and reason: ${edge.from} → ${edge.to}`,
      );
    } else {
      workflow.get(edge.to)!.push(...evidence);
    }
  }
  for (const [name, reason] of Object.entries(review.excluded)) {
    if (!byName.has(name)) {
      errors.push(
        `Excluded skill ${name} does not exist; remove it from scripts/manual-skills.review.json`,
      );
    } else if (!reason.trim()) {
      errors.push(`${name}: add an exclusion reason in scripts/manual-skills.review.json`);
    }
  }
  const selected = new Map(manual.map((skill) => [skill.name, skill]));
  if (selected.size !== manual.length) errors.push("Duplicate manual skill entries");
  const describedSeen = new Set<string>();
  for (const entry of review.described) {
    if (describedSeen.has(entry.name)) {
      errors.push(
        `Described skill ${entry.name} is listed more than once; remove the duplicate from scripts/manual-skills.review.json`,
      );
    }
    describedSeen.add(entry.name);
    if (!byName.has(entry.name)) {
      errors.push(
        `Described skill ${entry.name} does not exist; remove it from scripts/manual-skills.review.json`,
      );
      continue;
    }
    if (!entry.reason.trim()) {
      errors.push(`${entry.name}: add a described reason in scripts/manual-skills.review.json`);
    }
    if (!selected.has(entry.name)) {
      errors.push(
        `${entry.name}: described skill must be listed in src/client/skills/catalogue.ts`,
      );
    }
    if (entry.name in review.excluded) {
      errors.push(
        `${entry.name}: cannot be both described and excluded in scripts/manual-skills.review.json`,
      );
    }
  }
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
  const manualRecords = new Set<string>();
  for (const entry of review.manual) {
    if (manualRecords.has(entry.name)) {
      errors.push(
        `Manual record ${entry.name} is listed more than once; remove the duplicate from scripts/manual-skills.review.json`,
      );
    }
    manualRecords.add(entry.name);
    if (!selected.has(entry.name)) {
      errors.push(
        `Manual record ${entry.name} is not in src/client/skills/catalogue.ts; remove it from scripts/manual-skills.review.json`,
      );
    }
    if (!entry.reason.trim()) {
      errors.push(`${entry.name}: add a manual reason in scripts/manual-skills.review.json`);
    }
  }
  for (const skill of manual) {
    if (!manualRecords.has(skill.name)) {
      errors.push(`${skill.name}: add a manual reason in scripts/manual-skills.review.json`);
    }
  }
  const rows = skills.map((skill) => {
    const workflowEvidence = workflow.get(skill.name)!;
    const exclusion = review.excluded[skill.name];
    const described = review.described.find((entry) => entry.name === skill.name)?.reason;
    const manualReason = review.manual.find((entry) => entry.name === skill.name)?.reason;
    const destinations =
      Number(selected.has(skill.name)) +
      Number(workflowEvidence.length > 0) +
      Number(exclusion !== undefined);
    if (destinations === 0)
      errors.push(
        `${skill.name}: expected a reviewed destination (manual, workflow or excluded), found 0`,
      );
    if (exclusion !== undefined && selected.has(skill.name))
      errors.push(`${skill.name}: excluded skills cannot also be manual`);
    const destination = selected.has(skill.name)
      ? "manual"
      : exclusion !== undefined
        ? "excluded"
        : workflowEvidence.length > 0
          ? "workflow"
          : "unreviewed";
    return { ...skill, destination, workflowEvidence, exclusion, described, manualReason };
  });
  return { routingDigest, skills: rows, errors };
}
