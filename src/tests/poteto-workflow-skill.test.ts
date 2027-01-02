import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { loadPotetoWorkflowSkill, type WorkflowSkill } from "../poteto/workflow-skill.ts";

function fixturePath(body: string | undefined): string {
  const dir = mkdtempSync(join(tmpdir(), "workflow-skill-"));
  const path = join(dir, "SKILL.md");
  if (body !== undefined) writeFileSync(path, body);
  return path;
}

function loader(skills: WorkflowSkill | undefined, asked: string[] = []) {
  return async (name: string) => {
    asked.push(name);
    return skills;
  };
}

describe("loadPotetoWorkflowSkill", () => {
  it("prefers the registry copy", async () => {
    const asked: string[] = [];
    const skill = await loadPotetoWorkflowSkill(
      loader({ content: "registry", resourceBase: { kind: "directory", path: "/r" } }, asked),
      fixturePath(undefined),
    );
    expect(skill.content).toBe("registry");
    expect(skill.resourceBase).toEqual({ kind: "directory", path: "/r" });
    expect(asked).toEqual(["poteto-mode"]);
  });

  it("reads the packaged file when the registry misses and strips frontmatter", async () => {
    const path = fixturePath("---\nname: poteto-mode\ndescription: x\n---\n\n# Poteto mode\n");
    const skill = await loadPotetoWorkflowSkill(loader(undefined), path);
    expect(skill.content).toBe("# Poteto mode");
    expect(skill.resourceBase).toEqual({ kind: "directory", path: join(path, "..") });
  });

  it("trims content without frontmatter", async () => {
    const path = fixturePath("  # Just body  \n");
    const skill = await loadPotetoWorkflowSkill(loader(undefined), path);
    expect(skill.content).toBe("# Just body");
  });

  it("parses CRLF frontmatter", async () => {
    const path = fixturePath("---\r\nname: poteto-mode\r\n---\r\n\r\n# Body\r\n");
    const skill = await loadPotetoWorkflowSkill(loader(undefined), path);
    expect(skill.content).toBe("# Body");
  });

  it("parses a frontmatter block terminated at EOF", async () => {
    const path = fixturePath("---\nname: poteto-mode\n---");
    const skill = await loadPotetoWorkflowSkill(loader(undefined), path);
    expect(skill.content).toBe("");
  });

  it("fails loud on unterminated frontmatter", async () => {
    const path = fixturePath("---\nname: poteto-mode\n");
    await expect(loadPotetoWorkflowSkill(loader(undefined), path)).rejects.toThrow(/poteto-mode/);
  });

  it("fails loud when the packaged file is missing", async () => {
    await expect(
      loadPotetoWorkflowSkill(loader(undefined), "/nonexistent/SKILL.md"),
    ).rejects.toThrow(/poteto-mode/);
  });
});
