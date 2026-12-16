import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Context } from "@deepseek-ai/cordis";
import TypertRegistry from "@deepseek-ai/dsh-typert-registry";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { PotetoMaintenanceService } from "../../src/poteto/maintenance-service.ts";
import { POTETO_MAINTENANCE_SERVICE } from "../../src/poteto/maintenance-remote.ts";
import {
  queuedSessionIds,
  repairQueuePath,
  writeRepairQueue,
} from "../../src/poteto/maintenance.ts";
import type { PotetoModeTable } from "../../src/poteto/storage.ts";

const table: PotetoModeTable = {
  get: () => undefined,
  put: async () => {},
  delete: async () => false,
};

const homes: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const home of homes.splice(0)) rmSync(home, { recursive: true, force: true });
});

function tempHome(): string {
  mkdirSync(".tmp", { recursive: true });
  const home = mkdtempSync(join(".tmp", "repair-queue-"));
  homes.push(home);
  vi.stubEnv("DSH_HOME", home);
  return home;
}

async function mountMaintenance(list: () => Promise<unknown[]>) {
  const ctx = new Context();
  const host = ctx.plugin(() => {});
  await host.await();
  const root = host.ctx;
  root.provide("agents", { list: () => [], get: () => undefined });
  root.provide("sessionPersistence", { list });
  await root.plugin(TypertRegistry).await();
  await root.plugin(PotetoMaintenanceService, { table }).await();
  return {
    service: root.get(POTETO_MAINTENANCE_SERVICE) as PotetoMaintenanceService,
    dispose: () => host.dispose(),
  };
}

describe("legacy repair queue startup", () => {
  it("keeps queued sessions when persistence cannot be listed", async () => {
    tempHome();
    writeRepairQueue(["session-1"]);
    const mounted = await mountMaintenance(async () => {
      throw new Error("persistence offline");
    });
    try {
      expect(queuedSessionIds()).toEqual(new Set(["session-1"]));
      expect(mounted.service.consumeLegacyRepairResult()).toEqual({
        repaired: 0,
        failed: [{ sessionId: "session-1", message: "persistence offline" }],
      });
    } finally {
      await mounted.dispose();
    }
  });

  it("clears corrupt queue content and reports it", async () => {
    tempHome();
    writeRepairQueue(["session-1"]);
    writeFileSync(repairQueuePath(), "{ not json");
    const mounted = await mountMaintenance(async () => []);
    try {
      expect(existsSync(repairQueuePath())).toBe(false);
      expect(mounted.service.consumeLegacyRepairResult()?.failed[0]?.message).toContain(
        "the repair queue",
      );
    } finally {
      await mounted.dispose();
    }
  });

  it("stays mounted when a corrupt queue cannot be removed", async () => {
    tempHome();
    mkdirSync(repairQueuePath(), { recursive: true });
    const mounted = await mountMaintenance(async () => []);
    try {
      expect(existsSync(repairQueuePath())).toBe(true);
      expect(mounted.service.consumeLegacyRepairResult()?.failed[0]?.message).toBeTruthy();
    } finally {
      await mounted.dispose();
    }
  });
});
