import { reportCliError } from "./error.ts";
import { buildImage } from "../container/image.ts";
import { DEFAULT_CONFIG_FILE as CONFIG_FILE } from "../shared/paths.ts";
import { readRuntimeConfig } from "../config/config.ts";

await readRuntimeConfig(CONFIG_FILE);

try {
  console.log(`[image] ${buildImage()}`);
} catch (error) {
  reportCliError("image", error);
}
