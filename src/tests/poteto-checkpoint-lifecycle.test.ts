import type { Context } from "@deepseek-ai/cordis";
import type { Agent } from "@deepseek-ai/dsh-agent";
import type { Domain } from "@deepseek-ai/dsh-storage-domain";
import { describe, expect, it } from "vite-plus/test";

import { PotetoCheckpoints } from "../poteto/checkpoint-lifecycle.ts";
import type { PotetoCheckpointSettings } from "../poteto/checkpoint-settings.ts";
import type { potetoDomainSpec } from "../poteto/storage.ts";

const settings: PotetoCheckpointSettings = {
  contextPercent: 50,
  triggerTurns: 1,
  repeatTurns: 2,
};

type ContextText = (args: { agent?: Agent }) => string;

function harness(readReminderText: () => string, workflowAppliesTo = true) {
  const tables = new Map<string, Map<string, unknown>>();
  const contexts: ContextText[] = [];
  const table = (name: string) => {
    const rows = tables.get(name) ?? new Map<string, unknown>();
    tables.set(name, rows);
    return {
      get: (id: string) => rows.get(id),
      put: async (id: string, value: unknown) => {
        rows.set(id, value);
      },
      delete: async (id: string) => {
        rows.delete(id);
      },
    };
  };
  const ctx = {
    effect: (callback: () => unknown) => callback(),
    systemPrompt: {
      context: (definition: { text: ContextText }) => {
        contexts.push(definition.text);
        return () => {};
      },
    },
    on: () => () => {},
    get: () => undefined,
  } as unknown as Context;
  const domain = { table } as unknown as Domain<typeof potetoDomainSpec>;
  const checkpoints = new PotetoCheckpoints(ctx, domain, () => workflowAppliesTo, readReminderText);
  const agent = { session: { id: "session-1", header: {} } } as Agent;
  const reminderText = (): string => contexts[0]!({ agent });
  tables.get("poteto_checkpoints")!.set("session-1", settings);
  return { checkpoints, agent, reminderText };
}

describe("Poteto checkpoint reminder text", () => {
  it("reads the current global prompt only when a reminder is injected", async () => {
    let prompt = "First reminder.";
    const reads: string[] = [];
    const { checkpoints, agent, reminderText } = harness(() => {
      reads.push(prompt);
      return prompt;
    });

    await checkpoints.advance(agent, 1);
    expect(reminderText()).toBe("");
    expect(reads).toEqual([]);

    await checkpoints.advance(agent, 2);
    expect(reminderText()).toBe("First reminder.");
    expect(reads).toEqual(["First reminder."]);

    // A saved prompt applies to the next reminder; quiet turns still read nothing.
    prompt = "Updated reminder.";
    await checkpoints.advance(agent, 3);
    expect(reminderText()).toBe("");
    expect(reads).toHaveLength(1);

    await checkpoints.advance(agent, 4);
    expect(reminderText()).toBe("Updated reminder.");
    expect(reads).toEqual(["First reminder.", "Updated reminder."]);
  });

  it("injects no reminder text when the workflow does not apply", async () => {
    const reads: string[] = [];
    const { checkpoints, agent, reminderText } = harness(() => {
      reads.push("unused");
      return "unused";
    }, false);

    await checkpoints.advance(agent, 2);
    expect(reminderText()).toBe("");
    expect(reads).toEqual([]);
  });
});
