import { describe, expect, it } from "vite-plus/test";

import {
  resolveDialogClose,
  resolveGeneralClose,
  resolveRoleSaveClose,
} from "../client/pages/settings-close.ts";

describe("closing the configuration dialog", () => {
  it("keeps the general tab open when that page must stay open", () => {
    expect(resolveDialogClose("keep-open", "close")).toEqual({
      action: "keep-open",
      tab: "general",
    });
    expect(resolveDialogClose("keep-open", "discard")).toEqual({
      action: "keep-open",
      tab: "general",
    });
    expect(resolveDialogClose("keep-open", undefined)).toEqual({
      action: "keep-open",
      tab: "general",
    });
  });

  it("keeps the roles tab open when only that page must stay open", () => {
    expect(resolveDialogClose("close", "keep-open")).toEqual({
      action: "keep-open",
      tab: "roles",
    });
    expect(resolveDialogClose("discard", "keep-open")).toEqual({
      action: "keep-open",
      tab: "roles",
    });
  });

  it("asks for discard confirmation when either page reports unsaved work", () => {
    expect(resolveDialogClose("discard", "close")).toEqual({ action: "discard" });
    expect(resolveDialogClose("close", "discard")).toEqual({ action: "discard" });
    expect(resolveDialogClose("discard", "discard")).toEqual({ action: "discard" });
  });

  it("closes without confirmation when both pages are clean", () => {
    expect(resolveDialogClose("close", "close")).toEqual({ action: "close" });
    expect(resolveDialogClose("close", undefined)).toEqual({ action: "close" });
    expect(resolveDialogClose(undefined, "close")).toEqual({ action: "close" });
  });

  it("treats an unmounted page as closed", () => {
    expect(resolveDialogClose(undefined, undefined)).toEqual({ action: "close" });
    expect(resolveDialogClose(undefined, "discard")).toEqual({ action: "discard" });
    expect(resolveDialogClose(undefined, "keep-open")).toEqual({
      action: "keep-open",
      tab: "roles",
    });
    expect(resolveDialogClose("discard", undefined)).toEqual({ action: "discard" });
  });

  it("prefers the general tab when both pages must stay open", () => {
    expect(resolveDialogClose("keep-open", "keep-open")).toEqual({
      action: "keep-open",
      tab: "general",
    });
  });
});

describe("a role save decides whether the close continues", () => {
  it("keeps the dialog open after a rejected write", () => {
    expect(resolveRoleSaveClose({ failed: 1, remainingDrafts: false })).toBe("keep-open");
    expect(resolveRoleSaveClose({ failed: 2, remainingDrafts: true })).toBe("keep-open");
  });

  it("confirms the close while other drafts remain", () => {
    expect(resolveRoleSaveClose({ failed: 0, remainingDrafts: true })).toBe("discard");
  });

  it("closes once every draft was saved", () => {
    expect(resolveRoleSaveClose({ failed: 0, remainingDrafts: false })).toBe("close");
  });
});

describe("general settings close after pending writes settle", () => {
  it("keeps the dialog open when a pending write fails", () => {
    expect(resolveGeneralClose({ pendingFailed: true, dirty: false })).toBe("keep-open");
    expect(resolveGeneralClose({ pendingFailed: true, dirty: true })).toBe("keep-open");
  });

  it("asks to discard when the checkpoint draft differs from saved settings", () => {
    expect(resolveGeneralClose({ pendingFailed: false, dirty: true })).toBe("discard");
  });

  it("closes when no write is pending and the draft matches saved settings", () => {
    expect(resolveGeneralClose({ pendingFailed: false, dirty: false })).toBe("close");
  });
});
