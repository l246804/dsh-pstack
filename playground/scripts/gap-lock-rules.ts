import { createHash } from "node:crypto";

export interface LockedGap {
  id: string;
  description?: string;
  status: string;
}

export interface GapLock {
  gaps: Record<string, string>;
}

/** Shape of a dsh-wpp scenario relevant to native gap coverage. */
export interface GapScenarioRef {
  id: string;
  targets?: readonly string[];
}

export function gapDigest(gap: LockedGap): string {
  return createHash("sha256")
    .update(`${gap.id}\n${gap.description ?? ""}`)
    .digest("hex");
}

export function expectedGapLock(gaps: readonly LockedGap[]): GapLock {
  const entries = gaps
    .filter((gap) => gap.status === "confirmed")
    .map((gap) => [gap.id, gapDigest(gap)] as const)
    .sort(([left], [right]) => left.localeCompare(right));
  return { gaps: Object.fromEntries(entries) };
}

/**
 * dsh-wpp scenarios carry no `kind` or `gap` key. Confirmed native gaps map 1:1 to a
 * scenario with the same id that runs on the `native` target; other scenarios are probes.
 */
export function gapCoverageProblems(
  scenarios: readonly GapScenarioRef[],
  gaps: readonly LockedGap[],
): string[] {
  const problems: string[] = [];
  const knownIds = new Set(scenarios.map((scenario) => scenario.id));
  for (const gap of gaps) {
    if (gap.status !== "confirmed") continue;
    const matching = scenarios.filter((scenario) => scenario.id === gap.id);
    if (matching.length === 0) {
      problems.push(`confirmed gap ${gap.id} has no scenario named "${gap.id}"`);
      continue;
    }
    const coversNative = matching.some(
      (scenario) => scenario.targets === undefined || scenario.targets.includes("native"),
    );
    if (!coversNative) {
      problems.push(`scenario ${gap.id} for confirmed gap must include "native" in targets`);
    }
  }
  for (const scenario of scenarios) {
    if (knownIds.size !== scenarios.length) problems.push(`duplicate scenario id ${scenario.id}`);
  }
  return [...new Set(problems)];
}

export function gapLockProblems(gaps: readonly LockedGap[], lock: GapLock): string[] {
  const problems: string[] = [];
  const expected = expectedGapLock(gaps).gaps;
  const known = new Set(gaps.map((gap) => gap.id));
  const statusById = new Map(gaps.map((gap) => [gap.id, gap.status]));
  for (const [id, digest] of Object.entries(expected)) {
    const locked = lock.gaps[id];
    if (locked === undefined) {
      problems.push(
        `confirmed gap ${id} has no gap-lock entry; run vpx playground/scripts/gap-lock.ts --write`,
      );
    } else if (locked !== digest) {
      problems.push(
        `gap ${id} changed; review its scenario and run vpx playground/scripts/gap-lock.ts --write`,
      );
    }
  }
  for (const id of Object.keys(lock.gaps)) {
    if (!known.has(id)) problems.push(`gap-lock has an entry for unknown gap ${id}; remove it`);
    else if (statusById.get(id) !== "confirmed")
      problems.push(`gap-lock has non-confirmed gap ${id}; run --write`);
  }
  return problems;
}
