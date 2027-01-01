import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vite-plus/test";

import { listPstackOverrides } from "../scripts/lib/pstack-overrides.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

function read(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

interface Link {
  href: string;
}

function stripFences(text: string): string {
  let fenced = false;
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced;
        return "";
      }
      return fenced ? "" : line;
    })
    .join("\n");
}

function links(path: string): Link[] {
  const text = stripFences(read(path));
  const found: Link[] = [];
  for (const match of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    found.push({ href: match[1]! });
  }
  for (const match of text.matchAll(/<(?:a|link)\b[^>]*\bhref=["']([^"']+)["']/gi)) {
    found.push({ href: match[1]! });
  }
  for (const match of text.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
    found.push({ href: match[1]! });
  }
  return found;
}

function anchors(text: string): Set<string> {
  const found = new Set<string>();
  for (const match of text.matchAll(/<(?:a|span|div)\b[^>]*\b(?:id|name)=["']([^"']+)["']/gi)) {
    found.add(match[1]!);
  }
  let fenced = false;
  const slugCounts = new Map<string, number>();
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const slug = heading[1]!
      .replace(/`/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const seen = slugCounts.get(slug) ?? 0;
    slugCounts.set(slug, seen + 1);
    found.add(seen === 0 ? slug : `${slug}-${seen}`);
  }
  return found;
}

function linkProblems(files: readonly string[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    for (const { href } of links(file)) {
      if (/^(?:mailto|javascript):/i.test(href)) continue;
      if (/^https?:\/\//i.test(href)) {
        if (
          /^https?:\/\/(?:www\.)?github\.com\/l246804\/dsh-pstack\/(?:blob|tree|raw)\//i.test(href)
        ) {
          problems.push(`${file}: use a relative link for this repository's files, not ${href}`);
        }
        continue;
      }
      const [target, fragment] = href.split(/[?#]/, 2);
      const path =
        target === undefined || target === ""
          ? join(ROOT, file)
          : resolve(dirname(join(ROOT, file)), decodeURIComponent(target));
      if (!existsSync(path)) {
        problems.push(`${file}: link target does not exist: ${href}`);
        continue;
      }
      if (fragment === undefined || fragment === "" || !statSync(path).isFile()) continue;
      if (path.endsWith(".md")) {
        const fragmentText = decodeURIComponent(fragment);
        const known = anchors(readFileSync(path, "utf8"));
        if (!known.has(fragmentText) && !known.has(fragmentText.toLowerCase())) {
          problems.push(`${file}: link anchor does not exist: ${href}`);
        }
      }
    }
  }
  return problems;
}

const PACKAGED_DOC_PREFIXES = [
  ".agents/",
  "native/upstream/",
  "native/pstack/",
  "playground/.dsh-playground/",
  "skills/.agents/",
  "src/pstack-overrides/pstack/",
];

function maintainedDocs(): string[] {
  return execFileSync("git", ["ls-files", "*.md"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter(
      (file) => file !== "" && !PACKAGED_DOC_PREFIXES.some((prefix) => file.startsWith(prefix)),
    );
}

interface Section {
  heading: string | null;
  level: number;
  dataRows: string[];
  listItems: string[];
}

function sections(text: string): Section[] {
  const result: Section[] = [{ heading: null, level: 0, dataRows: [], listItems: [] }];
  let inTable = false;
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      inTable = false;
      continue;
    }
    if (inFence) continue;
    const heading = /^(#{1,2})\s+(.*)$/.exec(line);
    if (heading) {
      result.push({ heading: heading[2]!, level: heading[1]!.length, dataRows: [], listItems: [] });
      inTable = false;
      continue;
    }
    const current = result.at(-1)!;
    if (line.startsWith("|")) {
      if (/^\|\s*:?-{3,}/.test(line)) {
        inTable = true;
        continue;
      }
      if (inTable) current.dataRows.push(line);
      continue;
    }
    inTable = false;
    if (/^(?:\d+\.|[-*])\s/.test(line)) current.listItems.push(line);
  }
  return result;
}

const inlineCode = (text: string): string[] => [...(text.match(/`[^`]+`/g) ?? [])].sort();

function sentences(cell: string): string[] {
  return cell
    .replace(/`[^`]*`/g, "X")
    .replace(/\b(e\.g|i\.e|vs|etc)\./g, "$1<dot>")
    .replace(/^(\s*\d+)\.(?=\s)/gm, "$1<dot>")
    .split(/(?<=[。！？])|(?<=[.!?])(?=\s|$)/u)
    .map((sentence) => sentence.trim().replaceAll("<dot>", "."))
    .filter(Boolean);
}

function cells(row: string): string[] {
  return row
    .split(/(?<!\\)\|/)
    .slice(1, -1)
    .map((cell) => cell.replaceAll("\\|", "|"));
}

const BLOCK_ORDER: Record<"native" | "src", readonly (readonly [string, string])[]> = {
  native: [
    ["Tools", "Subagent fields"],
    ["Subagent fields", "Models"],
    ["Models", "setup-pstack"],
    ["setup-pstack", "Paths"],
    ["Paths", "Cursor-only features"],
  ],
  src: [
    ["Plugin tools", "Tools"],
    ["Tools", "Subagent fields"],
    ["Subagent fields", "Models"],
    ["Subagent fields", "Agent Teams"],
    ["Models", "Paths"],
    ["Paths", "Cursor-only features"],
    ["Local replacements", "Cursor-only features"],
  ],
};

const REQUIRED_BLOCKS: Record<"native" | "src", readonly string[]> = {
  native: ["Tools", "Subagent fields", "Models", "setup-pstack", "Paths", "Cursor-only features"],
  src: ["Tools", "Subagent fields", "Models", "Paths", "Cursor-only features"],
};

const ZH_HEADINGS: Record<string, string> = {
  "Plugin tools": "插件工具",
  Tools: "工具",
  "Subagent fields": "子代理字段",
  "Agent Teams": "Agent Teams",
  Models: "模型",
  "setup-pstack": "setup-pstack",
  Paths: "路径",
  "Local replacements": "本地替代",
  "Cursor-only features": "Cursor 专属功能",
};

function blockOrderProblems(
  kind: "native" | "src",
  headings: readonly string[],
  lang: "en" | "zh",
): string[] {
  const name = (block: string) => (lang === "zh" ? ZH_HEADINGS[block]! : block);
  const positions = new Map(headings.map((heading, index) => [heading, index]));
  const missing = REQUIRED_BLOCKS[kind]
    .filter((block) => !positions.has(name(block)))
    .map((block) => `missing required block "${name(block)}"`);
  const order = BLOCK_ORDER[kind].flatMap(([before, after]) => {
    const left = positions.get(name(before));
    const right = positions.get(name(after));
    return left === undefined || right === undefined || left < right
      ? []
      : [`place "${name(before)}" before "${name(after)}"`];
  });
  return [...missing, ...order];
}

describe("localized README links", () => {
  it("uses relative links for repository documents and resolves targets and anchors", () => {
    expect(linkProblems(["README.md", "README.zh.md"])).toEqual([]);
  });

  it("resolves links in maintained repository documents", () => {
    expect(linkProblems(maintainedDocs())).toEqual([]);
  });
});

describe("DSH adapter documents", () => {
  it.each(["native/dsh", "src/dsh"] as const)(
    "keeps %s translations aligned by section, rows and code spans",
    (base) => {
      const en = sections(read(`${base}.md`));
      const zh = sections(read(`${base}.zh.md`));
      expect(zh.length, `${base}.zh.md section count`).toBe(en.length);
      for (let index = 0; index < en.length; index++) {
        const left = en[index]!;
        const right = zh[index]!;
        expect(left.heading === null, `${base}.zh.md section ${index + 1} heading`).toBe(
          right.heading === null,
        );
        expect(right.dataRows.length, `${base}.zh.md section ${index + 1} table rows`).toBe(
          left.dataRows.length,
        );
        expect(right.listItems.length, `${base}.zh.md section ${index + 1} list items`).toBe(
          left.listItems.length,
        );
        const rows = [
          ...left.dataRows.map((row, rowIndex) => [row, right.dataRows[rowIndex] ?? ""] as const),
          ...left.listItems.map((row, rowIndex) => [row, right.listItems[rowIndex] ?? ""] as const),
        ];
        for (const [enRow, zhRow] of rows) {
          expect(inlineCode(zhRow), `${base}.zh.md row code spans: ${enRow}`).toEqual(
            inlineCode(enRow),
          );
        }
      }
    },
  );

  it.each([
    ["native/dsh", "native", "en"],
    ["native/dsh.zh", "native", "zh"],
    ["src/dsh", "src", "en"],
    ["src/dsh.zh", "src", "zh"],
  ] as const)("keeps %s sections in the expected block order", (base, kind, lang) => {
    const headings = sections(read(`${base}.md`))
      .filter((section) => section.heading !== null)
      .map((section) => section.heading!);
    expect(
      blockOrderProblems(kind, headings, lang),
      `${base}.md headings: ${headings.join(", ")}`,
    ).toEqual([]);
  });

  it.each(["native/dsh.md", "native/dsh.zh.md", "src/dsh.md", "src/dsh.zh.md"])(
    "limits every table cell in %s to three sentences",
    (file) => {
      const problems: string[] = [];
      for (const section of sections(read(file))) {
        for (const row of section.dataRows) {
          for (const cell of cells(row)) {
            if (sentences(cell).length > 3) {
              problems.push(`${file}: table cell exceeds three sentences: ${cell.trim()}`);
            }
          }
        }
      }
      expect(problems).toEqual([]);
    },
  );

  it("records a matching evidence row for every native answer row", () => {
    const answer = sections(read("native/dsh.md")).filter((section) => section.level === 2);
    const evidence = sections(read("native/dsh-evidence.md")).filter(
      (section) => section.level === 2,
    );
    expect(
      evidence.map((section) => section.heading),
      "native/dsh-evidence.md headings must match native/dsh.md",
    ).toEqual(answer.map((section) => section.heading));
    for (let index = 0; index < answer.length; index++) {
      const answerRows =
        answer[index]!.dataRows.length > 0
          ? answer[index]!.dataRows.length
          : answer[index]!.listItems.length;
      expect(
        evidence[index]!.dataRows.length,
        `native/dsh-evidence.md section "${evidence[index]!.heading}" needs one evidence row per native row (expected ${answerRows})`,
      ).toBe(answerRows);
      expect(
        evidence[index]!.dataRows.every((row) => {
          const rowCells = cells(row);
          return rowCells.length === 2 && rowCells.every((cell) => cell.trim() !== "");
        }),
        `native/dsh-evidence.md section "${evidence[index]!.heading}" needs non-empty evidence rows`,
      ).toBe(true);
    }
  });
});

describe("documentation registries", () => {
  it("lists every pstack override file in OVERRIDES.md", () => {
    const listed = [
      ...read("src/pstack-overrides/OVERRIDES.md").matchAll(/^\|\s*`([^`]+)`\s*\|/gm),
    ].map((match) => match[1]!);
    expect(
      listed.sort(),
      "src/pstack-overrides/OVERRIDES.md must list every file under src/pstack-overrides/pstack",
    ).toEqual(listPstackOverrides());
  });

  it("lists every directory with an AGENTS.md in the root directory table", () => {
    const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .filter((path) => path.endsWith("/AGENTS.md"))
      .map((path) => path.slice(0, -"/AGENTS.md".length))
      .sort();
    const listed = [...read("AGENTS.md").matchAll(/^\|\s*`([^`]+)\/`\s*\|/gm)].map(
      (match) => match[1]!,
    );
    expect(
      listed.sort(),
      "AGENTS.md directory table must list every directory with an AGENTS.md",
    ).toEqual(tracked);
  });

  it("keeps extension and regression tables complete with resolvable entry links", () => {
    const problems: string[] = [];
    for (const [file, columns] of [
      ["src/docs/extensions.md", 3],
      ["src/docs/regressions.md", 4],
    ] as const) {
      const rows = sections(read(file)).flatMap((item) => item.dataRows);
      for (const row of rows) {
        const rowCells = cells(row);
        if (rowCells.length !== columns || rowCells.some((cell) => cell.trim() === "")) {
          problems.push(`${file}: row must have ${columns} non-empty cells: ${row.trim()}`);
          continue;
        }
        const entry = rowCells.at(-1)!;
        if (!/\[[^\]]+\]\([^)]+\)/.test(entry)) {
          problems.push(`${file}: entry must link to a test or implementation file: ${row.trim()}`);
        }
      }
    }
    expect(problems).toEqual([]);
    expect(linkProblems(["src/docs/extensions.md", "src/docs/regressions.md"])).toEqual([]);
  });
});
