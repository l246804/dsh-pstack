/** Remote metadata for the session-scoped poteto-mode switch. */

import type { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";

import {
  REMOTE_PACKAGE,
  codec,
  directMethods,
  parameter,
  remoteInfo,
} from "../lib/typert-method.ts";
import {
  parsePotetoCheckpointSettings,
  type PotetoCheckpointSettings,
} from "./checkpoint-settings.ts";
import { parsePotetoCheckpointPrompt } from "./checkpoint-prompt.ts";

/** npm package owning these methods. */
export { REMOTE_PACKAGE };

export const POTETO_SERVICE = "pstackPotetoMode";

const stringValue = (value: unknown): string => {
  if (typeof value !== "string" || value.trim() === "")
    throw new TypeError("expected a non-empty string");
  return value;
};
const booleanValue = (value: unknown): boolean => {
  if (typeof value !== "boolean") throw new TypeError("expected a boolean");
  return value;
};
const modeStatus = (value: unknown): { readonly enabled: boolean } => ({
  enabled: booleanValue((value as { enabled?: unknown } | null)?.enabled),
});
const sessionId = parameter("sessionId", "PstackSessionId", stringValue);
const enabled = parameter("enabled", "PstackPotetoModeEnabled", booleanValue);
const status = codec("PstackPotetoModeStatus", modeStatus);
const restrictionStatus = codec("PstackSubagentModelRestrictionStatus", modeStatus);
const checkpoint = codec("PstackPotetoCheckpointSettings", parsePotetoCheckpointSettings);
const checkpointPrompt = codec("PstackPotetoCheckpointPrompt", (value: unknown) => ({
  prompt: parsePotetoCheckpointPrompt((value as { prompt?: unknown } | null)?.prompt),
}));

const method = directMethods(POTETO_SERVICE);

export const pstackPotetoRemote = remoteInfo([
  method("status", status, [sessionId]),
  method("setEnabled", status, [sessionId, enabled], true),
  method("getDefault", status),
  method("setDefault", status, [enabled], true),
  method("getAgentTeamDefault", status),
  method("setAgentTeamDefault", status, [enabled], true),
  method("getSubagentModelRestrictionDefault", restrictionStatus),
  method(
    "setSubagentModelRestrictionDefault",
    restrictionStatus,
    [parameter("enabled", "PstackSubagentModelRestrictionEnabled", booleanValue)],
    true,
  ),
  method("getCheckpointSettings", checkpoint),
  method(
    "setCheckpointSettings",
    checkpoint,
    [parameter("settings", "PstackPotetoCheckpointSettings", parsePotetoCheckpointSettings)],
    true,
  ),
  method("getCheckpointPrompt", checkpointPrompt),
  method(
    "setCheckpointPrompt",
    checkpointPrompt,
    [parameter("prompt", "PstackPotetoCheckpointPromptText", parsePotetoCheckpointPrompt)],
    true,
  ),
]);

type ModeResult = Promise<RemoteResult<{ enabled: boolean }>>;

export interface PstackPotetoModeNamespace {
  readonly pstackPotetoMode: {
    status(sessionId: string): ModeResult;
    setEnabled(sessionId: string, enabled: boolean, signal?: AbortSignal): ModeResult;
    getDefault(): ModeResult;
    setDefault(enabled: boolean, signal?: AbortSignal): ModeResult;
    getAgentTeamDefault(): ModeResult;
    setAgentTeamDefault(enabled: boolean, signal?: AbortSignal): ModeResult;
    getSubagentModelRestrictionDefault(): ModeResult;
    setSubagentModelRestrictionDefault(enabled: boolean, signal?: AbortSignal): ModeResult;
    getCheckpointSettings(): Promise<RemoteResult<PotetoCheckpointSettings>>;
    setCheckpointSettings(
      settings: PotetoCheckpointSettings,
      signal?: AbortSignal,
    ): Promise<RemoteResult<PotetoCheckpointSettings>>;
    getCheckpointPrompt(): Promise<RemoteResult<{ readonly prompt: string }>>;
    setCheckpointPrompt(
      prompt: string,
      signal?: AbortSignal,
    ): Promise<RemoteResult<{ readonly prompt: string }>>;
  };
}
