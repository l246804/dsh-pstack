import { describe, expect, it } from "vite-plus/test";

import LocalizedAgentPreset from "../preset.ts";

describe("LocalizedAgentPreset.Config", () => {
  it("accepts the preset availability values", () => {
    for (const availability of ["legacy", "hidden"] as const) {
      expect(
        LocalizedAgentPreset.Config({ id: "custom", plugins: [], availability }).availability,
      ).toBe(availability);
    }
  });

  it("rejects an unknown availability", () => {
    const parse = LocalizedAgentPreset.Config as unknown as (value: unknown) => unknown;
    expect(() => parse({ id: "custom", plugins: [], availability: "visible" })).toThrow();
  });
});
