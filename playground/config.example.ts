import { loadEnv } from "vite-plus";

import { fromHost } from "./runner/config/config-host.ts";
import type { PlaygroundConfig } from "./runner/types.ts";

// Vite's env loader: .env, .env.local, .env.playground, .env.playground.local.
// Copy this file to config.ts and fill real values. config.ts is gitignored.
const env = loadEnv("playground", process.cwd(), "PLAYGROUND_");
const isWsl =
  process.platform === "linux" &&
  (process.env.WSL_DISTRO_NAME !== undefined || process.env.WSL_INTEROP !== undefined);

export default {
  copyCredentials: false,

  // Providers become the worker's $DSH_HOME/cordis.patch.yml model rows.
  // fromHost extracts selected provider/model/effort subsets from the host profile.
  // A pi-ai route takes per-model efforts, as below. A DeepSeek route does not: it
  // selects models by id and takes one reasoning effort for the whole route.
  //   "deepseek-official": { models: [{ id: "deepseek-flash" }], reasoning: "high" }
  //   "deepseek-account": { account: true }   // requires copyCredentials: true
  // Defer host-profile discovery so worker shutdown and image build only need runtime settings.
  get providers() {
    return fromHost(
      {
        "your-provider": {
          // apiKey: "your-api-key", // optional; config.ts is gitignored
          models: [{ id: "your-model", efforts: ["low", "high"] }],
          reasoning: "low",
        },
      },
      { env },
    );
  },

  testModel: {
    provider: "your-provider",
    model: "your-model",
    effort: "low",
  },

  roleModels: {},

  runtime: {
    networkMode: process.platform === "linux" && !isWsl ? "host" : "bridge",
    workerPortBase: 8080,
    workspaceRoot: "playground/.workspace",
    workersDir: "playground/.workers",
    dockerBin: "docker",
    dshBin: "dsh",
    vpxBin: "vpx",
    pnpmBin: "pnpm",
  },
} satisfies PlaygroundConfig;
