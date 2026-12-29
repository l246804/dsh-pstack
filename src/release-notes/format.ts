/**
 * Pure release-notes format contract shared by repository scripts, Host, and Client.
 * This module must stay free of Node builtins (`tests/architecture.test.ts`).
 */

export type ReleaseNotesLanguage = "en" | "zh";

/** Language registry order mirrors ADR-0004: default (suffix "") first, then `.zh`. */
export const RELEASE_NOTES_LANGUAGES = [
  { id: "en", suffix: "", label: "English" },
  { id: "zh", suffix: ".zh", label: "简体中文" },
] as const satisfies readonly {
  readonly id: ReleaseNotesLanguage;
  readonly suffix: string;
  readonly label: string;
}[];

export const SECTION_ORDER = [
  "upgrade",
  "added",
  "changed",
  "fixed",
  "internal",
  "credits",
] as const;

export type SectionId = (typeof SECTION_ORDER)[number];

/** Exact `###` heading lines per language. Emoji and wording are part of the contract. */
export const SECTION_HEADINGS: Record<ReleaseNotesLanguage, Record<SectionId, string>> = {
  en: {
    upgrade: "### ⚠️ Upgrade and migration",
    added: "### ✨ Added",
    changed: "### 🔄 Changed",
    fixed: "### 🐛 Fixed",
    internal: "### 🛠️ Internal",
    credits: "### 💛 Credits",
  },
  zh: {
    upgrade: "### ⚠️ 升级与迁移",
    added: "### ✨ 新增",
    changed: "### 🔄 变更",
    fixed: "### 🐛 修复",
    internal: "### 🛠️ 内部",
    credits: "### 💛 鸣谢",
  },
};

/** Machine-stable section labels without heading markup, for UI tabs and badges. */
export const SECTION_LABELS: Record<ReleaseNotesLanguage, Record<SectionId, string>> = {
  en: {
    upgrade: "Upgrade and migration",
    added: "Added",
    changed: "Changed",
    fixed: "Fixed",
    internal: "Internal",
    credits: "Credits",
  },
  zh: {
    upgrade: "升级与迁移",
    added: "新增",
    changed: "变更",
    fixed: "修复",
    internal: "内部",
    credits: "鸣谢",
  },
};

const USER_SCOPES = [
  "skills",
  "poteto",
  "roles",
  "models",
  "subagent",
  "presets",
  "ui",
  "config",
] as const;

const INTERNAL_SCOPES = ["playground", "native", "release", "ci", "deps", "docs", "repo"] as const;

type ReleaseScope = (typeof USER_SCOPES)[number] | "dsh" | (typeof INTERNAL_SCOPES)[number];

const USER_SECTIONS: readonly SectionId[] = ["upgrade", "added", "changed", "fixed"];
const INTERNAL_SECTIONS: readonly SectionId[] = ["internal"];

/** Allowed section routing for every scope. Enforced by scripts and tests. */
export const SCOPE_ALLOWED_SECTIONS: Record<ReleaseScope, readonly SectionId[]> = {
  skills: USER_SECTIONS,
  poteto: USER_SECTIONS,
  roles: USER_SECTIONS,
  models: USER_SECTIONS,
  subagent: USER_SECTIONS,
  presets: USER_SECTIONS,
  ui: USER_SECTIONS,
  config: USER_SECTIONS,
  dsh: ["upgrade"],
  playground: INTERNAL_SECTIONS,
  native: INTERNAL_SECTIONS,
  release: INTERNAL_SECTIONS,
  ci: INTERNAL_SECTIONS,
  deps: INTERNAL_SECTIONS,
  docs: INTERNAL_SECTIONS,
  repo: INTERNAL_SECTIONS,
};

interface ReleaseItem {
  /** Undefined only for `credits` bullets. */
  readonly scope: ReleaseScope | undefined;
  /** Text after the `- **<scope>**:` prefix (or after `- ` for credits). */
  readonly text: string;
}

interface ReleaseSection {
  readonly id: SectionId;
  readonly heading: string;
  readonly body: string;
  readonly items: readonly ReleaseItem[];
}

export interface ParsedReleaseNotes {
  readonly language: ReleaseNotesLanguage;
  readonly lead: string;
  readonly sections: readonly ReleaseSection[];
}

const PLACEHOLDER_PATTERN = /待确认|\bTODO\b|\bTBD\b/;
const ITEM_PATTERN = /^- \*\*([a-z]+)\*\*[:：]\s*(\S.*)$/;
const CREDIT_PATTERN = /^- (\S.*)$/;

function headingLookup(language: ReleaseNotesLanguage): Map<string, SectionId> {
  const entries = Object.entries(SECTION_HEADINGS[language]) as [SectionId, string][];
  return new Map(entries.map(([id, heading]) => [heading, id]));
}

/**
 * Parse one release-notes document into a lead paragraph and ordered `###` sections.
 * Throws on malformed headings or structure. Use {@link validateReleaseNotes} for full checks.
 */
export function parseReleaseNotes(
  markdown: string,
  language: ReleaseNotesLanguage,
): ParsedReleaseNotes {
  const text = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");
  const known = headingLookup(language);
  const problems: string[] = [];

  for (const line of lines) {
    if (/^#{1,2}\s/.test(line)) {
      problems.push(`forbidden h1/h2 heading "${line}" (use ### section headings only)`);
    } else if (/^#{4,}\s/.test(line)) {
      problems.push(`forbidden deep heading "${line}" (use sub-bullets instead)`);
    }
  }

  const leadLines: string[] = [];
  const sections: ReleaseSection[] = [];
  let currentHeading: string | null = null;
  let currentId: SectionId | null = null;
  let currentLines: string[] = [];

  const flush = (): void => {
    if (currentHeading === null || currentId === null) return;
    const body = currentLines.join("\n").trim();
    sections.push({
      id: currentId,
      heading: currentHeading,
      body,
      items: parseSectionItems(body, currentId, problems),
    });
  };

  for (const line of lines) {
    if (line.startsWith("### ") || line.trim() === "###") {
      flush();
      currentHeading = line.trim();
      const id = known.get(currentHeading);
      if (id === undefined) {
        problems.push(`unknown section heading "${currentHeading}" for language "${language}"`);
        currentId = null;
      } else {
        currentId = id;
      }
      currentLines = [];
    } else if (currentHeading === null) {
      leadLines.push(line);
    } else {
      currentLines.push(line);
    }
  }
  flush();

  const seen = new Set<SectionId>();
  let lastOrder = -1;
  for (const section of sections) {
    if (seen.has(section.id)) {
      problems.push(`duplicate section ${section.heading}`);
    }
    seen.add(section.id);
    const order = SECTION_ORDER.indexOf(section.id);
    if (order < lastOrder) {
      problems.push(`section ${section.heading} is out of canonical order`);
    }
    lastOrder = Math.max(lastOrder, order);
  }

  if (problems.length > 0) {
    throw new Error(problems.join("; "));
  }
  return { language, lead: leadLines.join("\n").trim(), sections };
}

function parseSectionItems(body: string, sectionId: SectionId, problems: string[]): ReleaseItem[] {
  if (body === "") return [];
  const items: ReleaseItem[] = [];
  for (const rawLine of body.split("\n")) {
    if (/^\s/.test(rawLine) || rawLine.trim() === "") {
      if (items.length === 0 && rawLine.trim() !== "") {
        problems.push(`section ${sectionId} has content before its first bullet: "${rawLine}"`);
      }
      continue;
    }
    const match =
      sectionId === "credits" ? CREDIT_PATTERN.exec(rawLine) : ITEM_PATTERN.exec(rawLine);
    if (match === null) {
      problems.push(
        sectionId === "credits"
          ? `invalid credits bullet in ${sectionId}: "${rawLine}"`
          : `invalid item in ${sectionId} (expected "- **<scope>**：<text>"): "${rawLine}"`,
      );
      continue;
    }
    const scope = sectionId === "credits" ? undefined : (match[1] as ReleaseScope);
    items.push({ scope, text: match[2]! });
  }
  return items;
}

/** Strict validation for a new release document. Throws with every violation listed. */
export function validateReleaseNotes(
  markdown: string,
  language: ReleaseNotesLanguage,
): ParsedReleaseNotes {
  const parsed = parseReleaseNotes(markdown, language);
  const problems: string[] = [];

  if (parsed.lead === "") {
    problems.push("opening lead paragraph is missing");
  }
  if (PLACEHOLDER_PATTERN.test(markdown)) {
    problems.push('release notes still contain an unconfirmed placeholder ("待确认" or TODO/TBD)');
  }
  if (parsed.sections.length === 0) {
    problems.push("release notes must contain at least one ### section");
  }

  for (const section of parsed.sections) {
    if (section.items.length === 0) {
      problems.push(`section ${section.heading} is empty and must be omitted`);
      continue;
    }
    if (section.id === "credits") continue;
    for (const item of section.items) {
      const allowed = item.scope ? SCOPE_ALLOWED_SECTIONS[item.scope] : undefined;
      if (item.scope === undefined || allowed === undefined) {
        problems.push(`unknown scope "${String(item.scope)}" in ${section.heading}`);
      } else if (!allowed.includes(section.id)) {
        problems.push(
          `scope "${item.scope}" is not allowed in ${section.heading} (allowed: ${allowed.join(", ")})`,
        );
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(problems.join("; "));
  }
  return parsed;
}

/**
 * Verify that two language versions express the same change list:
 * identical non-empty section ids in order, identical item counts, and identical scope order.
 */
export function compareReleaseNotesAlignment(
  en: ParsedReleaseNotes,
  zh: ParsedReleaseNotes,
): string[] {
  const problems: string[] = [];
  const leftIds = en.sections.map((section) => section.id);
  const rightIds = zh.sections.map((section) => section.id);
  if (leftIds.join(",") !== rightIds.join(",")) {
    return [`localized section sets differ: en=[${leftIds.join(",")}] zh=[${rightIds.join(",")}]`];
  }
  for (let index = 0; index < en.sections.length; index++) {
    const left = en.sections[index]!;
    const right = zh.sections[index]!;
    if (left.items.length !== right.items.length) {
      problems.push(
        `section "${left.id}" item count differs: en=${left.items.length} zh=${right.items.length}`,
      );
      continue;
    }
    for (let i = 0; i < left.items.length; i++) {
      const a = left.items[i]!.scope;
      const b = right.items[i]!.scope;
      if (a !== b) {
        problems.push(`section "${left.id}" item ${i + 1} scope differs: en=${a} zh=${b}`);
      }
    }
  }
  return problems;
}

export function normalizeRepositoryBaseUrl(repository: unknown): string {
  const raw =
    typeof repository === "string"
      ? repository
      : typeof (repository as { url?: unknown } | null)?.url === "string"
        ? (repository as { url: string }).url
        : "";
  const url = raw
    .trim()
    .replace(/^git\+/, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+\/[^/\s]+\/[^/\s]+$/.test(url)) {
    throw new Error(`unsupported package.json repository URL: ${String(raw)}`);
  }
  return url;
}

export function rewriteReleaseLinksForVersion(
  markdown: string,
  version: string,
  repoBaseUrl: string,
): string {
  const base = `${repoBaseUrl.replace(/\/+$/, "")}/blob/v${version}/`;
  return markdown.replace(
    /(!?\[[^\]]*\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g,
    (_all, open: string, href: string, close: string) => {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) return `${open}${href}${close}`;
      const clean = href.replace(/^\.\//, "");
      const suffixIndex = clean.search(/[?#]/);
      const filePart = suffixIndex === -1 ? clean : clean.slice(0, suffixIndex);
      const suffix = suffixIndex === -1 ? "" : clean.slice(suffixIndex);
      const targetPath = new URL(
        filePart,
        "https://release-notes.invalid/docs/releases/",
      ).pathname.replace(/^\//, "");
      return `${open}${base}${targetPath}${suffix}${close}`;
    },
  );
}

/** Whether an archive markdown contains the Upgrade and migration section heading. */
export function hasUpgradeSection(
  markdown: string | null,
  language: ReleaseNotesLanguage,
): boolean {
  if (markdown === null) return false;
  const heading = SECTION_HEADINGS[language].upgrade;
  return markdown.split(/\r?\n/).some((line) => line.trim() === heading);
}
