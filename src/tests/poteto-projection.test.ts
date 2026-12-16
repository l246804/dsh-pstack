import { describe, expect, it } from "vite-plus/test";
import {
  SESSION_FORMAT_VERSION,
  SessionId,
  SessionLogOffset,
  SessionSeq,
} from "@deepseek-ai/dsh-session";
import type { SessionEvent, SessionHeader } from "@deepseek-ai/dsh-session";

import { createPotetoProjectionDefinition } from "../poteto/projection.ts";

const header: SessionHeader = {
  version: SESSION_FORMAT_VERSION,
  id: SessionId("session-1"),
  createdAt: 1_700_000_000_000,
  isSeeded: false,
};
const inheritedEventCount = SessionLogOffset(0);

function definitionFor(enabled: boolean) {
  return createPotetoProjectionDefinition(() => enabled);
}

function selectPreset(agentPreset: string, seq: number): SessionEvent {
  return {
    type: "agent-preset/selected",
    seq: SessionSeq(seq),
    time: seq,
    data: { agentPreset },
  };
}

describe("poteto projection snapshot", () => {
  it("invalidates cached projections that could enable Poteto for Chat", () => {
    expect(definitionFor(true).stateVersion).toBe(3);
  });

  it.each(["chat", "minimal"])("keeps the selection when starting in %s", (agentPreset) => {
    const definition = definitionFor(true);
    const state = definition.init({ ...header, agentPreset }, inheritedEventCount);
    expect(definition.wire.view(state)).toEqual({ supported: false, enabled: false });
    const standard = definition.apply(state, selectPreset("standard", 0));
    expect(definition.wire.view(standard)).toEqual({ supported: true, enabled: true });
  });

  it.each([true, false])("restores the %s selection after leaving Chat", (selected) => {
    const definition = definitionFor(selected);
    const start = definition.init({ ...header, agentPreset: "standard" }, inheritedEventCount);
    const first = definition.wire.view(start);
    expect(first).toEqual({ supported: true, enabled: selected });
    const chat = definition.apply(start, selectPreset("chat", 0));
    expect(definition.wire.view(chat)).toEqual({ supported: false, enabled: false });
    expect(definition.apply(chat, selectPreset("minimal", 1))).toBe(chat);
    const restored = definition.apply(chat, selectPreset("standard", 2));
    expect(definition.wire.view(restored)).toBe(first);
  });

  it("returns the same state for unrelated events", () => {
    const definition = definitionFor(true);
    const state = definition.init(header, inheritedEventCount);
    const event: SessionEvent = {
      type: "session/end-seed",
      seq: SessionSeq(0),
      time: 0,
      data: {},
    };

    expect(definition.apply(state, event)).toBe(state);
  });
});
