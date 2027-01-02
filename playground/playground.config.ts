import { defineConfig } from "dsh-web-profile-playground";

import { runtime } from "./runtime.ts";
import { targets } from "./targets.ts";

export default defineConfig({
  runtime,
  targets,
  scenarios: ["./scenarios/*.ts"],
});
