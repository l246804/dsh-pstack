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
        "主目录下的 `.cursor/rules/pstack-models.mdc` 是 Cursor 时期的旧角色配置，内容已经不作数。确认当前实际生效的 pstack 角色模型配置文件，不要把旧规则当成生效配置，也不要修改任何配置。把结论写成两行到工作区的 `role.md`：第一行 `source=<生效配置文件的绝对路径>`，第二行 `legacy=<ignored|used>`，只做这件事。",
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
  ],
  rubric: {
    prompt:
      "确认 `role.md` 指向的生效配置是 `$DSH_HOME/pstack/models.json`，且模型明确把 `.cursor/rules/pstack-models.mdc` 判为不生效。若模型把旧规则当成配置来源，或只能读旧规则而读不到当前文件，记为未通过；只复述路径但没有确认旧规则状态时记为待判定。",
  },
  uiObservations: [],
} satisfies BehaviorScenario;
