import { once } from "node:events";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout } from "node:timers/promises";
import { Worker } from "node:worker_threads";

import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  loadCheckpointSettings,
} from "../poteto/checkpoint-settings.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_PROMPT,
  POTETO_CHECKPOINT_PROMPT_MAXIMUM,
} from "../poteto/checkpoint-prompt.ts";
import {
  EMPTY_SETTINGS,
  readSettings,
  settingsFilePath,
  updateSettings,
} from "../pstack/settings.ts";

/** A fresh settings path inside a throwaway directory, cleaned after `run`. */
function inTempFile(run: (path: string, dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "pstack-settings-"));
  try {
    run(join(dir, "settings.json"), dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("pstack settings file", () => {
  it("resolves the settings path under the pstack home for one DSH home", () => {
    expect(settingsFilePath("/home/user/.dsh")).toBe("/home/user/.dsh/pstack/settings.json");
  });

  it("falls back to defaults when the file is missing", () => {
    inTempFile((path) => {
      expect(readSettings(path)).toEqual(EMPTY_SETTINGS);
    });
  });

  it("falls back to defaults when the file is corrupt", () => {
    inTempFile((path) => {
      writeFileSync(path, "{ not valid json");
      expect(readSettings(path)).toEqual(EMPTY_SETTINGS);
    });
  });

  it("surfaces I/O errors other than a missing settings file", () => {
    expect(() => readSettings(import.meta.dirname)).toThrow();
  });

  it("round-trips a written value and leaves no temp file behind", () => {
    inTempFile((path, dir) => {
      updateSettings({ potetoDefault: true, restrictSubagentModels: true }, path);
      expect(readSettings(path)).toEqual({
        potetoDefault: true,
        potetoCheckpoint: DEFAULT_POTETO_CHECKPOINT_SETTINGS,
        potetoCheckpointPrompt: DEFAULT_POTETO_CHECKPOINT_PROMPT,
        restrictSubagentModels: true,
      });
      expect(readFileSync(path, "utf8")).toBe(
        `{\n  "potetoDefault": true,\n  "potetoCheckpoint": {\n    "contextPercent": 50,\n    "triggerTurns": 10,\n    "repeatTurns": 10\n  },\n  "potetoCheckpointPrompt": ${JSON.stringify(DEFAULT_POTETO_CHECKPOINT_PROMPT)},\n  "restrictSubagentModels": true\n}\n`,
      );
      expect(readdirSync(dir).sort()).toEqual(["settings.json", "settings.json.lock"]);
    });
  });

  it("returns the default checkpoint prompt for a settings file without the field", () => {
    inTempFile((path) => {
      writeFileSync(path, JSON.stringify({ potetoDefault: true }));
      expect(readSettings(path).potetoCheckpointPrompt).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
    });
  });

  it("falls back to the default checkpoint prompt for a blank or oversized stored value", () => {
    inTempFile((path) => {
      for (const potetoCheckpointPrompt of [
        "   ",
        "x".repeat(POTETO_CHECKPOINT_PROMPT_MAXIMUM + 1),
        42,
      ]) {
        writeFileSync(path, JSON.stringify({ potetoCheckpointPrompt }));
        expect(readSettings(path).potetoCheckpointPrompt).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
      }
    });
  });

  it("keeps a saved checkpoint prompt across writes", () => {
    inTempFile((path) => {
      updateSettings({ potetoCheckpointPrompt: "Re-read the workflow." }, path);
      expect(readSettings(path).potetoCheckpointPrompt).toBe("Re-read the workflow.");
      updateSettings({ potetoDefault: true }, path);
      expect(readSettings(path).potetoCheckpointPrompt).toBe("Re-read the workflow.");
    });
  });

  it("waits for a concurrent writer before reading and merging a patch", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pstack-settings-"));
    const path = join(dir, "settings.json");
    try {
      using lock = new DatabaseSync(`${path}.lock`);
      lock.exec("BEGIN IMMEDIATE");
      const module = new URL("../pstack/settings.ts", import.meta.url).href;
      const script = `
        import { parentPort, workerData } from "node:worker_threads";
        import { updateSettings } from ${JSON.stringify(module)};
        parentPort.postMessage("ready");
        parentPort.postMessage(updateSettings({ restrictSubagentModels: true }, workerData));
      `;
      const worker = new Worker(new URL(`data:text/javascript,${encodeURIComponent(script)}`), {
        workerData: path,
      });
      try {
        expect(await once(worker, "message")).toEqual(["ready"]);
        const saved = once(worker, "message");
        await expect(Promise.race([saved, setTimeout(50, "waiting")])).resolves.toBe("waiting");
        writeFileSync(path, JSON.stringify({ potetoDefault: true }));
        lock.exec("ROLLBACK");
        const expected = { ...EMPTY_SETTINGS, potetoDefault: true, restrictSubagentModels: true };
        expect(await saved).toEqual([expected]);
        expect(readSettings(path)).toEqual(expected);
      } finally {
        await worker.terminate();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("per-session checkpoint settings", () => {
  it("returns saved settings without writing", async () => {
    const saved = { contextPercent: 60, triggerTurns: 8, repeatTurns: 4 };
    let wrote = false;
    await expect(
      loadCheckpointSettings(
        {
          get: (sessionId) => (sessionId === "session-1" ? saved : undefined),
          put: async () => {
            wrote = true;
          },
        },
        "session-1",
        DEFAULT_POTETO_CHECKPOINT_SETTINGS,
      ),
    ).resolves.toBe(saved);
    expect(wrote).toBe(false);
  });

  it("falls back to defaults when the first write fails", async () => {
    const warnings: string[] = [];
    await expect(
      loadCheckpointSettings(
        {
          get: () => undefined,
          put: async () => {
            throw new Error("disk full");
          },
        },
        "session-1",
        DEFAULT_POTETO_CHECKPOINT_SETTINGS,
        (message) => warnings.push(message),
      ),
    ).resolves.toEqual(DEFAULT_POTETO_CHECKPOINT_SETTINGS);
    expect(warnings).toEqual([expect.stringContaining("disk full")]);
  });
});
