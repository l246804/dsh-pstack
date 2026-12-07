export type SettingsCloseOutcome = "close" | "discard" | "keep-open";

export interface SettingsCloseHandle {
  prepareToClose(): SettingsCloseOutcome | Promise<SettingsCloseOutcome>;
}
