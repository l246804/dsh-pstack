export type SettingsCloseOutcome = "close" | "discard" | "keep-open";

export interface SettingsCloseHandle {
  prepareToClose(): SettingsCloseOutcome | Promise<SettingsCloseOutcome>;
}

/** The tab that keeps the dialog open when its page refuses to close. */
export type SettingsCloseTab = "general" | "roles";

export type DialogCloseDecision =
  | { readonly action: "keep-open"; readonly tab: SettingsCloseTab }
  | { readonly action: "discard" }
  | { readonly action: "close" };

/**
 * Combine both pages' close outcomes. A page that must stay open wins over the other
 * page's discard request, because its unsaved or failed work needs the user's attention.
 * An unmounted page reports `undefined` and counts as close.
 */
export function resolveDialogClose(
  general: SettingsCloseOutcome | undefined,
  roles: SettingsCloseOutcome | undefined,
): DialogCloseDecision {
  if (general === "keep-open") return { action: "keep-open", tab: "general" };
  if (roles === "keep-open") return { action: "keep-open", tab: "roles" };
  if (general === "discard" || roles === "discard") return { action: "discard" };
  return { action: "close" };
}

/** Outcome of a role save for the close path: a rejection keeps the dialog open. */
export function resolveRoleSaveClose(input: {
  readonly failed: number;
  readonly remainingDrafts: boolean;
}): SettingsCloseOutcome {
  if (input.failed > 0) return "keep-open";
  return input.remainingDrafts ? "discard" : "close";
}

/** Outcome of the checkpoint writes a close can trigger. */
export function resolveCheckpointClose(input: {
  readonly saveFailed: boolean;
  readonly pendingFailed: boolean;
  readonly dirty: boolean;
}): SettingsCloseOutcome {
  if (input.saveFailed || input.pendingFailed) return "keep-open";
  return input.dirty ? "discard" : "close";
}
