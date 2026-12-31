/** Global reminder text injected when a Poteto checkpoint fires. */

/** Opening line of the Poteto workflow section in the system prompt. */
export const POTETO_SECTION_OPENING = "Poteto workflow is active for this session.";

/**
 * Reminder text used until the user saves another one. A one-turn interval can
 * share one snapshot across turns when DSH deduplicates identical context.
 */
export const DEFAULT_POTETO_CHECKPOINT_PROMPT = `Poteto workflow checkpoint. In the system prompt, find the section beginning “${POTETO_SECTION_OPENING}” Re-read its opening instructions and the full poteto-mode skill that follows. Apply all relevant rules and required steps before continuing the current request.`;

/** Longest reminder text accepted from settings, in characters. */
export const POTETO_CHECKPOINT_PROMPT_MAXIMUM = 32768;

function readPrompt(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (text === "" || text.length > POTETO_CHECKPOINT_PROMPT_MAXIMUM) return undefined;
  return text;
}

/** Settings-file boundary: a missing, blank, or oversized text falls back to the default. */
export function normalizePotetoCheckpointPrompt(value: unknown): string {
  return readPrompt(value) ?? DEFAULT_POTETO_CHECKPOINT_PROMPT;
}

/** Remote write boundary: invalid input must not silently fall back. */
export function parsePotetoCheckpointPrompt(value: unknown): string {
  const prompt = readPrompt(value);
  if (prompt === undefined) {
    throw new TypeError(
      `prompt must be a non-empty string of at most ${POTETO_CHECKPOINT_PROMPT_MAXIMUM} characters`,
    );
  }
  return prompt;
}
