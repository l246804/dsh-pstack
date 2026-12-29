/**
 * Pure version comparison and release-prompt policy.
 * Browser-safe: no Node builtins.
 */

const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/;

export function isReleaseVersion(version: string): boolean {
  return VERSION_PATTERN.test(version);
}

/** SemVer comparison including prerelease precedence (0.7.0-rc.1 < 0.7.0). */
export function compareVersions(left: string, right: string): number {
  const parse = (version: string) => {
    const dash = version.indexOf("-");
    const core = dash === -1 ? version : version.slice(0, dash);
    const prerelease = dash === -1 ? "" : version.slice(dash + 1);
    return {
      core: core.split(".").map(Number),
      prerelease: prerelease === "" ? [] : prerelease.split("."),
    };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index++) {
    if (a.core[index] !== b.core[index]) return a.core[index]! - b.core[index]!;
  }
  if (a.prerelease.length === 0 || b.prerelease.length === 0) {
    return b.prerelease.length - a.prerelease.length;
  }
  for (let index = 0; index < Math.max(a.prerelease.length, b.prerelease.length); index++) {
    const leftPart = a.prerelease[index];
    const rightPart = b.prerelease[index];
    if (leftPart === undefined) return -1;
    if (rightPart === undefined) return 1;
    if (leftPart === rightPart) continue;
    const leftNumber = /^\d+$/.test(leftPart);
    const rightNumber = /^\d+$/.test(rightPart);
    if (leftNumber && rightNumber) return Number(leftPart) - Number(rightPart);
    if (leftNumber !== rightNumber) return leftNumber ? -1 : 1;
    return leftPart < rightPart ? -1 : 1;
  }
  return 0;
}

export function sortVersionsDesc(versions: readonly string[]): string[] {
  return [...versions].sort((left, right) => compareVersions(right, left));
}

type ReleasePromptDecision =
  | { readonly kind: "none" }
  | { readonly kind: "baseline"; readonly version: string }
  | {
      readonly kind: "show";
      readonly activeVersion: string;
      /** Null when an existing user upgrades from a version before release notes existed. */
      readonly fromVersion: string | null;
      /** Versions with release notes in `(lastSeen, active]` (or `[active]` when `fromVersion` is null), newest first. */
      readonly versions: readonly string[];
    };

/**
 * Decide whether the user should see release notes for the currently running plugin version.
 * - Same version or downgrade: never prompt.
 * - Never seen notes and no prior DSH sessions (fresh install): record baseline silently.
 * - Never seen notes but DSH has prior sessions: show only `activeVersion` without claiming a source version.
 * - Normal upgrade: merge every archived version in `(lastSeenVersion, activeVersion]`.
 */
export function decideReleasePrompt(input: {
  readonly activeVersion: string;
  readonly lastSeenVersion: string | null;
  readonly hasPriorUsage: boolean;
  readonly availableVersions: readonly string[];
}): ReleasePromptDecision {
  const { activeVersion, lastSeenVersion, hasPriorUsage, availableVersions } = input;
  if (lastSeenVersion === null) {
    if (!hasPriorUsage) return { kind: "baseline", version: activeVersion };
    if (!availableVersions.includes(activeVersion)) return { kind: "none" };
    return {
      kind: "show",
      activeVersion,
      fromVersion: null,
      versions: [activeVersion],
    };
  }
  if (compareVersions(activeVersion, lastSeenVersion) <= 0) return { kind: "none" };
  const versions = sortVersionsDesc(
    availableVersions.filter(
      (version) =>
        compareVersions(version, lastSeenVersion) > 0 &&
        compareVersions(version, activeVersion) <= 0,
    ),
  );
  if (versions.length === 0) return { kind: "none" };
  return {
    kind: "show",
    activeVersion,
    fromVersion: lastSeenVersion,
    versions,
  };
}

/** Reject acknowledgement of an older version so a stale tab cannot overwrite newer read state. */
export function shouldRecordAcknowledgement(
  requestedVersion: string,
  activeVersion: string,
  currentLastSeen: string | null,
): boolean {
  if (requestedVersion !== activeVersion) return false;
  if (currentLastSeen === null) return true;
  return compareVersions(requestedVersion, currentLastSeen) >= 0;
}
