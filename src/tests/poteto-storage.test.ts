import { describe, expect, it } from "vite-plus/test";

import {
  potetoDomainSpec,
  readPotetoMode,
  writePotetoMode,
  type PotetoModeRecord,
  type PotetoModeTable,
} from "../poteto/storage.ts";

function memoryTable(): PotetoModeTable {
  const records = new Map<string, PotetoModeRecord>();
  return {
    get: (sessionId) => records.get(sessionId),
    put: async (sessionId, record) => {
      records.set(sessionId, record);
    },
    delete: async (sessionId) => records.delete(sessionId),
  };
}

describe("poteto storage domain", () => {
  it("keeps the existing switch table and stores checkpoint settings per session", () => {
    expect(potetoDomainSpec).toMatchObject({
      name: "pstack",
      version: 1,
      layout: "per-record",
    });
    expect(
      potetoDomainSpec.tables["poteto_modes"]?.valueSchema.safeParse({ enabled: true }).success,
    ).toBe(true);
    const schema = potetoDomainSpec.tables.poteto_checkpoints.valueSchema;
    const settings = { contextPercent: 50, triggerTurns: 10, repeatTurns: 10 };
    expect(schema.parse(settings)).toEqual(settings);
    expect(schema.safeParse({ ...settings, contextPercent: 0 }).success).toBe(false);
  });

  it("round-trips the saved selection", async () => {
    const table = memoryTable();

    expect(readPotetoMode(table, "session-1")).toBeUndefined();
    await writePotetoMode(table, "session-1", true);
    expect(readPotetoMode(table, "session-1")).toBe(true);
    await writePotetoMode(table, "session-1", false);
    expect(readPotetoMode(table, "session-1")).toBe(false);
  });
});
