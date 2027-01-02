/** Targets for the dsh-pstack playground. */
import type { PatchRow, Target } from "dsh-web-profile-playground";

import { modelPatchRows, providerEnv } from "./host-profile.ts";
import { localConfig } from "./local-config.ts";
import { DEFAULT_GENUI_VERSION, genuiTarballFileName } from "./scripts/fetch-genui.ts";
import { pstackRoles, unattendedPermission } from "./seeds.ts";

/** Packed root plugin produced by scripts/pack-plugin.ts, relative to the config directory. */
const PLUGIN_TARBALL = "./vendor/dsh-pstack.tgz";
const GENUI_TARBALL = `./vendor/${genuiTarballFileName(DEFAULT_GENUI_VERSION)}`;
const CONTAINER_NATIVE_SKILLS = "/dsh/pstack-native/skills";

const modelRows = modelPatchRows();
const baseEnv = providerEnv();

const commonRows: PatchRow[] = [
  { id: "locale", name: "@deepseek-ai/dsh-client-locale", config: { preference: "zh" } },
];

/** Scenario permission baseline: unattended workspace-write with approvals disabled. */
const scenarioPermissionRows: PatchRow[] = [
  { id: "approval", name: "@deepseek-ai/dsh-user-approval", config: { policy: "never" } },
  unattendedPermission("workspace-write"),
];

const nativeSkillPatch: PatchRow[] = [
  {
    insert: [
      {
        id: "pstack-native-skills",
        name: "@deepseek-ai/dsh-skill-filesystem",
        config: {
          providerName: "pstack-native",
          includeDefaultRoots: false,
          watch: false,
          bundledSkillDir: CONTAINER_NATIVE_SKILLS,
        },
      },
    ],
  },
];

function nativeSeed(genui: boolean): Target {
  return {
    env: baseEnv,
    mounts: [{ source: "../native/pstack", target: "/dsh/pstack-native", readonly: true }],
    profile: {
      ...(genui ? { packages: [GENUI_TARBALL] } : {}),
      patch: [...modelRows, ...commonRows, ...scenarioPermissionRows, ...nativeSkillPatch],
    },
  };
}

function adaptedScenarioSeed(genui: boolean): Target {
  return {
    env: baseEnv,
    profile: {
      packages: genui ? [PLUGIN_TARBALL, GENUI_TARBALL] : [PLUGIN_TARBALL],
      patch: [...modelRows, ...commonRows, ...scenarioPermissionRows],
    },
  };
}

function adaptedManualSeed(): Target {
  return {
    env: baseEnv,
    ...(Object.keys(localConfig.roles ?? {}).length > 0
      ? { dshHome: { files: pstackRoles() } }
      : {}),
    profile: {
      packages: [PLUGIN_TARBALL],
      // Manual preview and ad-hoc UI checks keep DSH default permission presets and page approvals.
      patch: [...modelRows, ...commonRows],
    },
  };
}

export const targets = {
  /** Native pstack skills from native/pstack, without the dsh-pstack plugin. */
  native: nativeSeed(false),
  /** Native baseline with the render comparison dependency installed. */
  "native-render": nativeSeed(true),
  /** Installed dsh-pstack plugin; scenario seeds set the Poteto default. */
  adapted: adaptedScenarioSeed(false),
  /** Installed dsh-pstack plugin with the render comparison dependency. */
  "adapted-render": adaptedScenarioSeed(true),
  /** Manual preview of the adapted plugin with DSH default permissions. */
  preview: adaptedManualSeed(),
  /** Agent ad-hoc UI verification worker with DSH default permissions. */
  ui: adaptedManualSeed(),
} satisfies Record<string, Target>;
