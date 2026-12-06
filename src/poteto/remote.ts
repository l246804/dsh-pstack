/** Remote metadata for the session-scoped poteto-mode switch. */

import type { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";

import {
  REMOTE_PACKAGE,
  codec,
  directMethod,
  parameter,
  remoteInfo,
  type DirectOptions,
} from "../lib/typert-method.ts";
import {
  parsePotetoCheckpointSettings,
  type PotetoCheckpointSettings,
} from "./checkpoint-settings.ts";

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

function modeMethod<Output>(options: DirectOptions<Output>) {
  return directMethod<object, Output>(POTETO_SERVICE, options);
}

export const pstackPotetoRemote = remoteInfo([
  modeMethod({ method: "status", parameters: [sessionId], result: status }),
  modeMethod({
    method: "setEnabled",
    parameters: [sessionId, enabled],
    result: status,
    cancellation: true,
  }),
  modeMethod({ method: "getDefault", parameters: [], result: status }),
  modeMethod({ method: "setDefault", parameters: [enabled], result: status, cancellation: true }),
  modeMethod({ method: "getAgentTeamDefault", parameters: [], result: status }),
  modeMethod({
    method: "setAgentTeamDefault",
    parameters: [enabled],
    result: status,
    cancellation: true,
  }),
  modeMethod({
    method: "getSubagentModelRestrictionDefault",
    parameters: [],
    result: restrictionStatus,
  }),
  modeMethod({
    method: "setSubagentModelRestrictionDefault",
    parameters: [parameter("enabled", "PstackSubagentModelRestrictionEnabled", booleanValue)],
    result: restrictionStatus,
    cancellation: true,
  }),
  modeMethod({ method: "getCheckpointSettings", parameters: [], result: checkpoint }),
  modeMethod({
    method: "setCheckpointSettings",
    parameters: [
      parameter("settings", "PstackPotetoCheckpointSettings", parsePotetoCheckpointSettings),
    ],
    result: checkpoint,
    cancellation: true,
  }),
]);

export interface PstackPotetoModeNamespace {
  readonly pstackPotetoMode: {
    status(sessionId: string): Promise<RemoteResult<{ enabled: boolean }>>;
    setEnabled(
      sessionId: string,
      enabled: boolean,
      signal?: AbortSignal,
    ): Promise<RemoteResult<{ enabled: boolean }>>;
    getDefault(): Promise<RemoteResult<{ enabled: boolean }>>;
    setDefault(enabled: boolean, signal?: AbortSignal): Promise<RemoteResult<{ enabled: boolean }>>;
    getAgentTeamDefault(): Promise<RemoteResult<{ enabled: boolean }>>;
    setAgentTeamDefault(
      enabled: boolean,
      signal?: AbortSignal,
    ): Promise<RemoteResult<{ enabled: boolean }>>;
    getSubagentModelRestrictionDefault(): Promise<RemoteResult<{ enabled: boolean }>>;
    setSubagentModelRestrictionDefault(
      enabled: boolean,
      signal?: AbortSignal,
    ): Promise<RemoteResult<{ enabled: boolean }>>;
    getCheckpointSettings(): Promise<RemoteResult<PotetoCheckpointSettings>>;
    setCheckpointSettings(
      settings: PotetoCheckpointSettings,
      signal?: AbortSignal,
    ): Promise<RemoteResult<PotetoCheckpointSettings>>;
  };
}
