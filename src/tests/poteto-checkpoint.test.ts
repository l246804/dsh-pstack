import { describe, expect, it } from "vite-plus/test";

import {
  advanceCheckpoint,
  initialCheckpointState,
  resetCheckpointAfterCompaction,
} from "../poteto/checkpoint.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  normalizePotetoCheckpointSettings,
  parsePotetoCheckpointSettings,
} from "../poteto/checkpoint-settings.ts";

const settings = DEFAULT_POTETO_CHECKPOINT_SETTINGS;

describe("Poteto checkpoint settings", () => {
  it("falls back to the default settings for missing or invalid fields", () => {
    expect(normalizePotetoCheckpointSettings(undefined)).toEqual(settings);
    expect(
      normalizePotetoCheckpointSettings({
        contextPercent: 0,
        triggerTurns: 1.5,
        repeatTurns: 1001,
      }),
    ).toEqual(settings);
  });

  it("parses valid values and rejects invalid writes", () => {
    expect(
      parsePotetoCheckpointSettings({ contextPercent: 60, triggerTurns: 12, repeatTurns: 8 }),
    ).toEqual({ contextPercent: 60, triggerTurns: 12, repeatTurns: 8 });
    expect(() =>
      parsePotetoCheckpointSettings({ contextPercent: 101, triggerTurns: 10, repeatTurns: 10 }),
    ).toThrow("contextPercent");
    expect(() =>
      parsePotetoCheckpointSettings({ contextPercent: 50, triggerTurns: 0, repeatTurns: 10 }),
    ).toThrow("triggerTurns");
  });
});

describe("Poteto checkpoint state machine", () => {
  it("honors configured trigger and repeat intervals", () => {
    const custom = { contextPercent: 50, triggerTurns: 3, repeatTurns: 2 };
    let state = initialCheckpointState(1, custom);
    state = advanceCheckpoint(state, { turn: 2, settings: custom });
    expect(state.remindTurn).toBeNull();
    state = advanceCheckpoint(state, { turn: 3, settings: custom });
    expect(state.remindTurn).toBe(3);
    state = advanceCheckpoint(state, { turn: 5, settings: custom });
    expect(state.remindTurn).toBe(5);
  });

  it("fires at the trigger turn and repeats at the configured interval", () => {
    let state = initialCheckpointState(1, settings);
    for (let turn = 1; turn < 10; turn += 1) {
      state = advanceCheckpoint(state, { turn, settings });
      expect(state.remindTurn).toBeNull();
    }
    state = advanceCheckpoint(state, { turn: 10, settings });
    expect(state.remindTurn).toBe(10);
    expect(state.triggered).toBe(true);
    for (let turn = 11; turn < 20; turn += 1) {
      state = advanceCheckpoint(state, { turn, settings });
      expect(state.remindTurn).toBeNull();
    }
    state = advanceCheckpoint(state, { turn: 20, settings });
    expect(state.remindTurn).toBe(20);
  });

  it("starts a cycle early when context occupancy reaches the threshold", () => {
    let state = initialCheckpointState(1, settings);
    state = advanceCheckpoint(state, {
      turn: 3,
      pressureTokens: 500,
      contextWindow: 1000,
      settings,
    });
    expect(state.remindTurn).toBe(3);
    state = advanceCheckpoint(state, {
      turn: 3,
      pressureTokens: 600,
      contextWindow: 1000,
      settings,
    });
    expect(state.remindTurn).toBe(3);
    state = advanceCheckpoint(state, {
      turn: 13,
      pressureTokens: 600,
      contextWindow: 1000,
      settings,
    });
    expect(state.remindTurn).toBe(13);
  });

  it("resets the cycle after compaction and ignores the stale pressure sample", () => {
    let state = resetCheckpointAfterCompaction(15, 600);
    expect(state.triggered).toBe(false);
    expect(state.epochStartTurn).toBe(15);
    expect(state.lastReminderTurn).toBe(15);
    expect(state.suppressContext).toBe(true);

    state = advanceCheckpoint(state, {
      turn: 16,
      pressureTokens: 600,
      contextWindow: 1000,
      settings,
    });
    expect(state.remindTurn).toBeNull();
    expect(state.suppressContext).toBe(true);

    state = advanceCheckpoint(state, {
      turn: 16,
      pressureTokens: 300,
      contextWindow: 1000,
      settings,
    });
    expect(state.suppressContext).toBe(false);
    expect(state.remindTurn).toBeNull();

    state = advanceCheckpoint(state, {
      turn: 25,
      pressureTokens: 300,
      contextWindow: 1000,
      settings,
    });
    expect(state.remindTurn).toBe(25);
  });

  it("restarts the count after manual compaction before the first step of a resumed session", () => {
    let state = resetCheckpointAfterCompaction(30);
    for (let turn = 31; turn < 40; turn += 1) {
      state = advanceCheckpoint(state, { turn, settings });
      expect(state.remindTurn).toBeNull();
    }
    state = advanceCheckpoint(state, { turn: 40, settings });
    expect(state.remindTurn).toBe(40);
  });
});
