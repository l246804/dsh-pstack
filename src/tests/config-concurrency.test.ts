import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { describe, expect, it } from "vite-plus/test";
import { lockConfigurationFile } from "../pstack/config-lock.ts";
import { EMPTY_SETTINGS, readSettings } from "../pstack/settings.ts";

const editorUrl = new URL("../roles/role-editor.ts", import.meta.url).href;
const settingsUrl = new URL("../pstack/settings.ts", import.meta.url).href;
const migrationUrl = new URL("../compat/migrate-pstack-home.ts", import.meta.url).href;

describe("configuration writers across processes", () => {
  it.each(["settings", "role", "batch", "budget", "migration"])(
    "%s waits for the shared file lock and preserves the latest committed values",
    async (operation) => {
      mkdirSync(".tmp", { recursive: true });
      const home = mkdtempSync(resolve(".tmp/config-concurrency-"));
      const path = join(home, "pstack", operation === "settings" ? "settings.json" : "models.json");
      const lock = lockConfigurationFile(path);
      const initialRole = { kind: "inherit", alias: "auto" };
      writeFileSync(
        path,
        JSON.stringify(
          operation === "settings"
            ? {}
            : {
                version: 2,
                roles: { "bug-fix": [initialRole] },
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
          : operation === "batch" ? await saveRoleConfigurations(path, [request], llm, signal)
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
            operation === "settings"
              ? { potetoDefault: true }
              : {
                  version: 2,
                  roles: { "bug-fix": [initialRole], "perf-issue": [initialRole] },
                },
          ),
        );
        lock.close();
        locked = false;
        const [message] = await saved;
        if (operation === "role" || operation === "budget") expect(message.result.ok).toBe(true);
        if (operation === "batch") expect(message.result[0].ok).toBe(true);
        if (operation === "settings") {
          expect(readSettings(path)).toEqual({
            ...EMPTY_SETTINGS,
            potetoDefault: true,
            restrictSubagentModels: true,
          });
        } else {
          const document = JSON.parse(readFileSync(path, "utf8"));
          expect(document.roles["perf-issue"]).toEqual([initialRole]);
          if (operation === "role" || operation === "batch") {
            expect(document.roles["bug-fix"]).toEqual([
              { kind: "inherit", alias: "inherit-parent" },
            ]);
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
});
