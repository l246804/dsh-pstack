/** Client snapshot of the durable poteto selection kept in the storage sidecar. */

import { z } from "zod";
import type { SessionEvent, SessionHeader } from "@deepseek-ai/dsh-session";
import type { ProjectionDefinition } from "@deepseek-ai/dsh-session-projection";
import type {} from "@deepseek-ai/dsh-agent-preset-registry";

import { potetoSupportsPreset } from "./preset-gate.ts";

declare module "@deepseek-ai/dsh-session-projection/types" {
  interface SessionProjectionMap {
    /** Poteto availability and initial switch value for the current preset. */
    potetoMode: PotetoModeView;
  }
}

export interface PotetoProjectionState {
  readonly selected: boolean;
  readonly supported: boolean;
}

/** Client view of one Session's poteto selection. */
export interface PotetoModeView {
  readonly supported: boolean;
  readonly enabled: boolean;
}

const stateSchema = z
  .object({ selected: z.boolean(), supported: z.boolean() })
  .strict() satisfies z.ZodType<PotetoProjectionState>;
const viewSchema = z
  .object({ supported: z.boolean(), enabled: z.boolean() })
  .strict() satisfies z.ZodType<PotetoModeView>;

/** Reuse the wire value so an unchanged selection publishes nothing. */
const ENABLED_VIEW: PotetoModeView = { supported: true, enabled: true };
const DISABLED_VIEW: PotetoModeView = { supported: true, enabled: false };
const UNSUPPORTED_VIEW: PotetoModeView = { supported: false, enabled: false };

/** A wire-bearing projection, as required by the registry's public overload. */
type PotetoProjectionDefinition = Omit<
  ProjectionDefinition<"potetoMode", PotetoProjectionState>,
  "wire"
> & {
  wire: NonNullable<ProjectionDefinition<"potetoMode", PotetoProjectionState>["wire"]>;
};

/** Build the projection from the Session's saved selection resolver. */
export function createPotetoProjectionDefinition(
  readSelection: (header: SessionHeader) => boolean,
): PotetoProjectionDefinition {
  return {
    key: "potetoMode",
    stateVersion: 3,
    stateSchema,
    init: (header: SessionHeader): PotetoProjectionState => ({
      selected: readSelection(header),
      supported: potetoSupportsPreset(header.agentPreset),
    }),
    apply(state: PotetoProjectionState, event: SessionEvent): PotetoProjectionState {
      if (event.type !== "agent-preset/selected") return state;
      const supported = potetoSupportsPreset(event.data.agentPreset);
      return supported === state.supported ? state : { ...state, supported };
    },
    wire: {
      viewSchema,
      view(state: PotetoProjectionState): PotetoModeView {
        if (!state.supported) return UNSUPPORTED_VIEW;
        return state.selected ? ENABLED_VIEW : DISABLED_VIEW;
      },
    },
  } satisfies ProjectionDefinition<"potetoMode", PotetoProjectionState>;
}
