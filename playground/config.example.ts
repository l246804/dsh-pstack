import type { LocalPlaygroundConfig } from "./local-config.ts";

/**
 * Template for local playground settings.
 * Copy to playground/config.local.ts (gitignored) and keep only the fields you need.
 * Unset fields fall back to the host web profile. Environment variables such as
 * PLAYGROUND_HOST_PATCH, PLAYGROUND_MODEL_PROVIDER, PLAYGROUND_MODEL_ID,
 * PLAYGROUND_MODEL_EFFORT and PLAYGROUND_ALT_MODEL_ID override this file.
 */
const example = {
  // hostPatch: "/path/to/cordis.patch.yml",
  model: { provider: "your-provider", model: "your-model", effort: "low" },
  altModel: { provider: "your-provider", model: "your-alt-model", effort: "low" },
  roles: {
    "bug-fix": { provider: "your-provider", model: "your-model", effort: "low" },
    "swarm workers": [
      { provider: "your-provider", model: "your-model", effort: "low" },
      { provider: "your-provider", model: "your-alt-model", effort: "low" },
    ],
  },
} satisfies LocalPlaygroundConfig;

export default example;
