import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_POTETO_CHECKPOINT_PROMPT,
  POTETO_CHECKPOINT_PROMPT_MAXIMUM,
  normalizePotetoCheckpointPrompt,
  parsePotetoCheckpointPrompt,
} from "../poteto/checkpoint-prompt.ts";

const oversized = "x".repeat(POTETO_CHECKPOINT_PROMPT_MAXIMUM + 1);

describe("Poteto checkpoint prompt", () => {
  it("defaults to the existing hardcoded checkpoint reminder", () => {
    expect(DEFAULT_POTETO_CHECKPOINT_PROMPT).toBe(
      "Poteto workflow checkpoint. In the system prompt, find the section beginning “Poteto workflow is active for this session.” Re-read its opening instructions and the full poteto-mode skill that follows. Apply all relevant rules and required steps before continuing the current request.",
    );
  });

  it("falls back to the default for missing, blank, or oversized stored text", () => {
    expect(normalizePotetoCheckpointPrompt(undefined)).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
    expect(normalizePotetoCheckpointPrompt(42)).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
    expect(normalizePotetoCheckpointPrompt("   ")).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
    expect(normalizePotetoCheckpointPrompt(oversized)).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
  });

  it("keeps a valid stored text without surrounding whitespace", () => {
    expect(normalizePotetoCheckpointPrompt("  Re-read the workflow.  ")).toBe(
      "Re-read the workflow.",
    );
  });

  it("rejects invalid writes instead of falling back", () => {
    expect(parsePotetoCheckpointPrompt("  Re-read the workflow.  ")).toBe("Re-read the workflow.");
    expect(() => parsePotetoCheckpointPrompt(undefined)).toThrow("prompt");
    expect(() => parsePotetoCheckpointPrompt("")).toThrow("prompt");
    expect(() => parsePotetoCheckpointPrompt("   ")).toThrow("prompt");
    expect(() => parsePotetoCheckpointPrompt(oversized)).toThrow("prompt");
  });
});
