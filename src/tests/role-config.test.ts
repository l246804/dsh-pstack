import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { parseLegacyRoute as parseRoute } from "../compat/legacy-route.ts";
import { findRole } from "../roles/role-manifest.ts";
import {
  parseRoleConfiguration,
  readConfiguredRoles,
  readRoleConfiguration,
} from "../roles/role-store.ts";

const directories: string[] = [];

function homeWithRoles(document: Record<string, unknown> | undefined): string {
  const directory = mkdtempSync(join(tmpdir(), "pstack-roles-"));
  directories.push(directory);
  if (document !== undefined) {
    const path = jsonPath(directory);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(document, null, 2)}\n`);
  }
  return directory;
}

function jsonPath(directory: string): string {
  return join(directory, "pstack", "models.json");
}

afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

describe("role manifest, parser, and route selection", () => {
  it("keeps commas that belong to a role key", () => {
    expect(findRole("feature, refactoring")?.key).toBe("feature, refactoring");
    expect(findRole("  FEATURE ,  REFACTORING ")?.key).toBe("feature, refactoring");
  });

  it("parses an exact route with an effort token", () => {
    expect(parseRoute("provider/model [high]").route).toEqual({
      kind: "route",
      provider: "provider",
      model: "model",
      effort: "high",
    });
    expect(parseRoute("inherit-parent").route).toEqual({
      kind: "inherit",
      alias: "inherit-parent",
    });
    expect(parseRoute("AUTO").route).toEqual({ kind: "inherit", alias: "auto" });
  });

  it("rejects whitespace in provider, model, or effort", () => {
    expect(parseRoute("provider name/model").route).toBeUndefined();
    expect(parseRoute("provider/model name").route).toBeUndefined();
    expect(parseRoute("provider/model [high tier]").route).toBeUndefined();
  });

  it("parses a JSON document into budget and role routes", () => {
    const parsed = parseRoleConfiguration(
      JSON.stringify({
        version: 2,
        budget: "large (xhigh)",
        roles: {
          "bug-fix": [{ kind: "route", provider: "provider", model: "model", effort: "high" }],
          "arena runners": [
            { kind: "route", provider: "provider", model: "a", effort: "high" },
            { kind: "route", provider: "provider", model: "b", effort: "low" },
          ],
        },
      }),
      "/home/user/.dsh/pstack/models.json",
    );
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    expect(parsed.budget).toBe("large (xhigh)");
    expect(parsed.roles.get("bug-fix")?.routes[0]).toMatchObject({
      model: "model",
      effort: "high",
    });
    expect(parsed.roles.get("arena runners")?.routes).toHaveLength(2);
    expect(parsed.issues).toEqual([]);
  });

  it("reports unknown roles and malformed routes without inventing line numbers", () => {
    const parsed = parseRoleConfiguration(
      JSON.stringify({
        version: 2,
        roles: { "bug-fix": [{ kind: "route", provider: "" }], "retired role": [] },
      }),
      "/x",
    );
    expect(parsed.status).toBe("loaded");
    if (parsed.status !== "loaded") return;
    const messages = parsed.issues.map((issue) => issue.message);
    expect(messages).toContain("bug-fix: entry 1 provider must be a non-empty string");
    expect(messages).toContain('unknown pstack role "retired role"');
  });

  it("ignores unknown role keys and keeps known roles usable", () => {
    const path = jsonPath(
      homeWithRoles({
        version: 2,
        roles: {
          "bug-fix": [{ kind: "inherit", alias: "auto" }],
          "typo-role": [{ kind: "inherit", alias: "auto" }],
        },
      }),
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      expect(readConfiguredRoles(path)?.has("bug-fix")).toBe(true);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("typo-role"));
    } finally {
      warn.mockRestore();
    }
  });

  it("still rejects malformed entries on a known role", () => {
    const path = jsonPath(
      homeWithRoles({
        version: 2,
        roles: { "bug-fix": [{ kind: "route", model: "model-a" }] },
      }),
    );
    expect(() => readConfiguredRoles(path)).toThrow(/invalid configuration/u);
  });

  it("rejects an unsupported document version", () => {
    expect(() => parseRoleConfiguration(JSON.stringify({ version: 3, roles: {} }), "/x")).toThrow(
      /version/,
    );
    expect(() => parseRoleConfiguration("not json", "/x")).toThrow();
  });

  it("distinguishes a missing file from an unreadable path", () => {
    expect(readRoleConfiguration(jsonPath(homeWithRoles(undefined))).status).toBe("missing");
    expect(readRoleConfiguration(homeWithRoles(undefined)).status).toBe("unreadable");
  });
});
