/** Preset gate for the session-scoped poteto workflow. */

/** Both built-in presets supply a complete system prompt and omit skill tools. */
const POTETO_INCAPABLE_PRESETS: ReadonlySet<string> = new Set(["minimal", "chat"]);

/**
 * Whether the poteto workflow may run for a session composed from `agentPreset`.
 * A missing id stays available, matching deployments that do not compose a
 * preset per session.
 */
export function potetoSupportsPreset(agentPreset: string | undefined): boolean {
  return agentPreset === undefined || !POTETO_INCAPABLE_PRESETS.has(agentPreset);
}

/** Whether one Session runs the poteto workflow, from its preset, saved switch, and global default. */
export function resolvePotetoEnabled(input: {
  readonly agentPreset: string | undefined;
  readonly selected: boolean | undefined;
  readonly byDefault: boolean;
}): boolean {
  return potetoSupportsPreset(input.agentPreset) && (input.selected ?? input.byDefault);
}

/**
 * Whether a new Session should record its resolved default as an explicit
 * selection. Every capable Session gets one at creation, so a later change to
 * the global default cannot silently flip an existing Session.
 */
export function shouldSeedPotetoDefault(input: {
  readonly agentPreset: string | undefined;
  readonly selected: boolean | undefined;
}): boolean {
  return potetoSupportsPreset(input.agentPreset) && input.selected === undefined;
}

/**
 * Whether the poteto workflow owns one Agent. A subagent is a delegate that
 * carries its own preset persona, so neither the session's workflow prompt nor
 * its native delegation restrictions may follow it, even when the global default
 * is on.
 */
export function potetoWorkflowApplies(input: {
  readonly enabled: boolean;
  readonly origin: string | undefined;
}): boolean {
  return input.enabled && input.origin !== "subagent";
}

/**
 * Whether the poteto workflow denies the native delegation tools for one Agent.
 * The restriction keeps delegation on the pstack path (ADR-0019), so a session
 * whose preset blocks `pstack_subagent` keeps its native delegation.
 */
export function potetoRestrictsNativeTools(input: {
  readonly enabled: boolean;
  readonly origin: string | undefined;
  readonly hasPstackSubagent: boolean;
}): boolean {
  return potetoWorkflowApplies(input) && input.hasPstackSubagent;
}
