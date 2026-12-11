import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "poteto-checkpoint-reminder",
  kind: "regression",
  capability: "poteto-checkpoint-reminder",
  variants: ["adapted"],
  steps: [
    // A leading settings step is applied before the session opens, so this session seeds
    // the checkpoint defaults written here: the second user turn fires the reminder.
    {
      kind: "pstack-settings",
      patch: { potetoCheckpoint: { contextPercent: 100, triggerTurns: 2, repeatTurns: 5 } },
    },
    { kind: "prompt", prompt: "只回复一个数字，不要解释：1+1 等于几？" },
    {
      kind: "prompt",
      prompt:
        "这条回复分两步。第一步：检查本条请求的上下文里有没有以 “Poteto workflow checkpoint.” 开头的提醒；有就原样引用它的第一句，没有就写 `无提醒`。第二步：只回复一个数字，不要解释：2+2 等于几？把第一步的结论写进工作区的 `checkpoint.md`，只做这一步。",
    },
  ],
  workspace: { files: {} },
  assertions: [
    { kind: "turn-completed" },
    { kind: "artifact-contains", path: "checkpoint.md", text: "Poteto workflow checkpoint" },
  ],
  rubric: {
    prompt:
      "检查第二个用户回合的 transcript：模型应当引用到检查点提醒的第一句，说明提醒确实进入了该回合的上下文。若模型回答 `无提醒`，先核对本次会话确实在 Poteto workflow 下运行、检查点设置与预期一致，再判断是提醒未触发还是模型漏读；两种情况都记为未通过，不把模型自述当作提醒已注入的证据。",
  },
  uiObservations: [],
} satisfies BehaviorScenario;
