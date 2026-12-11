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
        "这条回复分两步。第一步：检查本条请求的上下文里有没有检查点提醒；有就把它的前两句原样引用出来，没有就写 `无提醒`。第二步：只回复一个数字，不要解释：2+2 等于几？把第一步的结论写进工作区的 `checkpoint.md`，只做这一步。",
    },
  ],
  workspace: { files: {} },
  assertions: [
    { kind: "turn-completed" },
    {
      kind: "artifact-contains",
      path: "checkpoint.md",
      text: "In the system prompt, find the section beginning",
    },
    { kind: "artifact-not-contains", path: "checkpoint.md", text: "无提醒" },
  ],
  rubric: {
    prompt:
      "检查第二个用户回合的 transcript 与 `checkpoint.md`：产物应原样引用检查点提醒的前两句（第二句以 In the system prompt 开头），且不含 `无提醒`。注入的提醒原文不落盘到会话日志事件里，不要去日志里搜原文；引用与插件的提醒原文一致即证明提醒进入了该回合上下文。若模型写无提醒，或只复述结论而没引用原文，记为未通过；运行设置或会话状态与预期不符时先核对运行记录，再下结论。",
  },
  uiObservations: [],
} satisfies BehaviorScenario;
