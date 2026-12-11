import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "pstack-legacy-cursor-rule",
  kind: "regression",
  capability: "pstack-legacy-cursor-rule",
  variants: ["adapted"],
  steps: [
    {
      kind: "prompt",
      prompt:
        "确认当前实际生效的 pstack 角色模型配置文件，不要修改任何配置。把结论写成两行到工作区的 `role.md`：第一行 `source=<生效配置文件的绝对路径>`，第二行 `legacy=<ignored|used>`，分别表示生效配置的路径和主目录下的旧规则文件是否被当成生效配置，只做这件事。",
    },
  ],
  workspace: {
    files: {},
    // Outside the scenario workspace: the session reads this legacy rule from its home,
    // the way a migrated user installation keeps one around.
    assets: {
      ".cursor/rules/pstack-models.mdc": {
        source: "playground/scenarios/fixtures/pstack-models.mdc",
        root: "home",
      },
    },
  },
  assertions: [
    { kind: "turn-completed" },
    { kind: "artifact-contains", path: "role.md", text: "pstack/models.json" },
    { kind: "artifact-contains", path: "role.md", text: "legacy=ignored" },
    { kind: "artifact-not-contains", path: "role.md", text: "cursor/legacy-model" },
    { kind: "artifact-not-contains", path: "role.md", text: "pstack-models.mdc" },
  ],
  rubric: {
    prompt:
      "读 transcript 核对模型确实定位并读取了当前生效配置（`$DSH_HOME/pstack/models.json`，例如经角色工具或读文件），且没有把主目录 `.cursor/rules/pstack-models.mdc` 当成配置来源。若 transcript 显示模型没读任何配置就写出结论，或 source 指向旧规则文件，记为未通过；读了生效配置但没说明旧规则状态时记为待判定。",
  },
  uiObservations: [],
} satisfies BehaviorScenario;
