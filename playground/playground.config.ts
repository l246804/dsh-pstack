import { defineConfig } from "dsh-web-profile-playground";

import { runtime, targets } from "./targets.ts";

export default defineConfig({
  runtime,
  targets,
  scenarios: ["./scenarios/*.ts"],
});
