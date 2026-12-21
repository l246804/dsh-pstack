import { fork } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import type { LlmRuntime } from "@deepseek-ai/dsh-llm";
import { describe, expect, it } from "vite-plus/test";
import { lockConfigurationFile } from "../pstack/config-lock.ts";
import { EMPTY_SETTINGS, readSettings } from "../pstack/settings.ts";
import { saveRoleConfigurations } from "../roles/role-editor.ts";

const editorUrl = new URL("../roles/role-editor.ts", import.meta.url).href;
const settingsUrl = new URL("../pstack/settings.ts", import.meta.url).href;
const migrationUrl = new URL("../compat/migrate-pstack-home.ts", import.meta.url).href;

describe("configuration writers across processes", () => {
  it.each(["settings", "role", "batch", "budget", "migration", "settings-migration"])(
    "%s waits for the shared file lock and preserves the latest committed values",
    async (operation) => {
      mkdirSync(".tmp", { recursive: true });
      const home = mkdtempSync(resolve(".tmp/config-concurrency-"));
      const settingsFile = operation === "settings" || operation === "settings-migration";
      const path = join(home, "pstack", settingsFile ? "settings.json" : "models.json");
      const lock = lockConfigurationFile(path);
      const initialRole = { kind: "inherit", alias: "auto" } as const;
      const version = operation === "migration" ? 1 : 2;
      const storedRole = version === 1 ? "auto" : initialRole;
      writeFileSync(
        operation === "settings-migration" ? join(home, "pstack-settings.json") : path,
        JSON.stringify(
          settingsFile
            ? { potetoDefault: false }
            : {
                version,
                roles: { "bug-fix": [storedRole] },
              },
        ),
      );
      const script = join(home, "writer.mjs");
      writeFileSync(
        script,
        `
        import { saveRoleConfiguration, saveRoleConfigurations, saveBudgetConfiguration } from ${JSON.stringify(editorUrl)};
        import { updateSettings } from ${JSON.stringify(settingsUrl)};
        import { migratePstackHome } from ${JSON.stringify(migrationUrl)};
        const path = ${JSON.stringify(path)};
        const operation = ${JSON.stringify(operation)};
        const llm = { listProviders: () => [] };
        const signal = new AbortController().signal;
        const request = { key: "bug-fix", routes: [{ kind: "inherit", alias: "inherit-parent" }] };
        process.send("ready");
        const result = operation === "settings" ? updateSettings({ restrictSubagentModels: true }, path)
          : operation === "role" ? await saveRoleConfiguration(path, request, llm, signal)
          : operation === "batch" ? await saveRoleConfigurations(path, [request, { ...request, key: "hillclimb" }], llm, signal)
          : operation === "budget" ? await saveBudgetConfiguration(path, { tier: "large", scope: "concrete" }, llm, signal)
          : migratePstackHome(${JSON.stringify(home)});
        process.send({ result });
      `,
      );
      const child = fork(script, { execArgv: ["--import", "vite-plus/register"], silent: true });
      const exited = once(child, "exit");
      let stderr = "";
      child.stderr?.on("data", (chunk) => {
        stderr += String(chunk);
      });
      const earlyExit = exited.then(() => {
        throw new Error(`writer exited before replying: ${stderr}`);
      });
      let locked = true;
      try {
        expect(await Promise.race([once(child, "message"), earlyExit])).toEqual([
          "ready",
          undefined,
        ]);
        const saved = Promise.race([once(child, "message"), earlyExit]);
        expect(await Promise.race([saved, setTimeout(75, "waiting")])).toBe("waiting");
        writeFileSync(
          path,
          JSON.stringify(
            settingsFile
              ? { potetoDefault: true }
              : {
                  version,
                  roles: { "bug-fix": [storedRole], "perf-issue": [storedRole] },
                },
          ),
        );
        lock.close();
        locked = false;
        const competingRoles = ["feature, refactoring", "judgment and prose"];
        const competingBatch =
          operation === "batch"
            ? saveRoleConfigurations(
                path,
                competingRoles.map((key) => ({ key, routes: [initialRole] })),
                { listProviders: () => [] } as unknown as LlmRuntime,
                new AbortController().signal,
              )
            : undefined;
        const [[message], competingResults] = await Promise.all([saved, competingBatch]);
        if (operation === "role" || operation === "budget") expect(message.result.ok).toBe(true);
        if (operation === "batch") {
          expect(message.result.map((row: { ok: boolean }) => row.ok)).toEqual([true, true]);
          expect(competingResults?.map((row) => row.ok)).toEqual([true, true]);
        }
        if (settingsFile) {
          expect(readSettings(path)).toEqual({
            ...EMPTY_SETTINGS,
            potetoDefault: true,
            restrictSubagentModels: operation === "settings",
          });
          if (operation === "settings-migration") {
            expect(existsSync(join(home, "pstack-settings.json"))).toBe(true);
          }
        } else {
          const document = JSON.parse(readFileSync(path, "utf8"));
          expect(document.version).toBe(2);
          expect(document.roles["perf-issue"]).toEqual([initialRole]);
          if (operation === "role" || operation === "batch") {
            expect(document.roles["bug-fix"]).toEqual([
              { kind: "inherit", alias: "inherit-parent" },
            ]);
          }
          if (operation === "batch") {
            expect(document.roles["hillclimb"]).toEqual([
              { kind: "inherit", alias: "inherit-parent" },
            ]);
            for (const key of competingRoles) expect(document.roles[key]).toEqual([initialRole]);
          }
          if (operation === "budget") expect(document.budget).toBe("large (xhigh)");
        }
      } finally {
        if (locked) lock.close();
        child.kill();
        await exited;
        rmSync(home, { recursive: true, force: true });
      }
    },
  );

  it("stops waiting for the configuration lock at the wait limit", () => {
    mkdirSync(".tmp", { recursive: true });
    const home = mkdtempSync(resolve(".tmp/config-lock-timeout-"));
    const path = join(home, "settings.json");
    const lock = lockConfigurationFile(path);
    try {
      const started = Date.now();
      expect(() => lockConfigurationFile(path)).toThrow();
      const waited = Date.now() - started;
      expect(waited).toBeGreaterThanOrEqual(1500);
      expect(waited).toBeLessThan(2500);
    } finally {
      lock.close();
      rmSync(home, { recursive: true, force: true });
    }
  });
});
