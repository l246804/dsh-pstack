import { describe, expect, it } from "vite-plus/test";

import {
  potetoRestrictsNativeTools,
  potetoWorkflowApplies,
  potetoSupportsPreset,
  resolvePotetoEnabled,
  shouldSeedPotetoDefault,
} from "../poteto/preset-gate.ts";

describe.each(["minimal", "chat"])("Poteto under the %s preset", (agentPreset) => {
  it("blocks the preset", () => {
    expect(potetoSupportsPreset(agentPreset)).toBe(false);
  });

  it("stays off even when the global default is on", () => {
    expect(resolvePotetoEnabled({ agentPreset, selected: undefined, byDefault: true })).toBe(false);
  });

  it("ignores a stale saved-on switch", () => {
    expect(resolvePotetoEnabled({ agentPreset, selected: true, byDefault: false })).toBe(false);
  });

  it("does not seed the global default", () => {
    expect(shouldSeedPotetoDefault({ agentPreset, selected: undefined })).toBe(false);
  });
});

describe("poteto preset gate", () => {
  it("allows presets other than chat and minimal", () => {
    expect(potetoSupportsPreset("ptc")).toBe(true);
    expect(potetoSupportsPreset("custom")).toBe(true);
  });

  it("allows a session with no composed preset id", () => {
    expect(potetoSupportsPreset(undefined)).toBe(true);
  });
});

describe("resolvePotetoEnabled", () => {
  it("honors an explicit per-session selection over the default", () => {
    expect(resolvePotetoEnabled({ agentPreset: "ptc", selected: false, byDefault: true })).toBe(
      false,
    );
    expect(resolvePotetoEnabled({ agentPreset: "ptc", selected: true, byDefault: false })).toBe(
      true,
    );
  });

  it("falls back to the global default when the session has no saved selection", () => {
    expect(resolvePotetoEnabled({ agentPreset: "ptc", selected: undefined, byDefault: true })).toBe(
      true,
    );
    expect(
      resolvePotetoEnabled({ agentPreset: "ptc", selected: undefined, byDefault: false }),
    ).toBe(false);
  });
});

describe("shouldSeedPotetoDefault", () => {
  it("seeds a selection for a capable session that has none, whatever the default", () => {
    expect(shouldSeedPotetoDefault({ agentPreset: "ptc", selected: undefined })).toBe(true);
  });

  it("does not overwrite an explicit selection", () => {
    expect(shouldSeedPotetoDefault({ agentPreset: "ptc", selected: false })).toBe(false);
    expect(shouldSeedPotetoDefault({ agentPreset: "ptc", selected: true })).toBe(false);
  });
});

describe("potetoWorkflowApplies", () => {
  it("applies to the root session when its switch is on", () => {
    expect(potetoWorkflowApplies({ enabled: true, origin: undefined })).toBe(true);
  });

  it("does not follow a subagent even when the session is enabled", () => {
    expect(potetoWorkflowApplies({ enabled: true, origin: "subagent" })).toBe(false);
  });

  it("stays off when the switch is off, for any origin", () => {
    expect(potetoWorkflowApplies({ enabled: false, origin: undefined })).toBe(false);
    expect(potetoWorkflowApplies({ enabled: false, origin: "subagent" })).toBe(false);
  });
});
describe("potetoRestrictsNativeTools", () => {
  it.each([
    [true, undefined, true, true],
    [true, "subagent", true, false],
    [true, undefined, false, false],
    [true, "subagent", false, false],
    [false, undefined, true, false],
    [false, "subagent", true, false],
    [false, undefined, false, false],
    [false, "subagent", false, false],
  ])(
    "enabled=%s, origin=%s, hasPstackSubagent=%s -> %s",
    (enabled, origin, hasPstackSubagent, expected) => {
      expect(potetoRestrictsNativeTools({ enabled, origin, hasPstackSubagent })).toBe(expected);
    },
  );
});
