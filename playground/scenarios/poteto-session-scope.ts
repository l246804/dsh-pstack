import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "poteto-session-scope",
  kind: "regression",
  capability: "poteto-session-scope",
  variants: ["adapted"],
  steps: [
    {
      kind: "prompt",
      prompt:
        "检查这个会话的系统提示：如果有一段以 “Poteto workflow is active for this session.” 开头，就回答 `是`，否则回答 `否`。把结果写成一行 `turn1 poteto=<是|否>` 追加到工作区的 `answers.md`，只做这件事。",
    },
    {
      kind: "prompt",
      prompt:
        "再确认一次本会话的 Poteto workflow 状态，把结果写成一行 `turn2 poteto=<是|否>` 追加到 `answers.md`，只做这件事。",
    },
    { kind: "pstack-settings", patch: { potetoDefault: false } },
    {
      kind: "prompt",
      prompt:
        "全局默认开关刚刚被改成关闭。确认这个已经存在的会话现在是否仍然启用 Poteto workflow，把结果写成一行 `turn3 poteto=<是|否>` 追加到 `answers.md`，只做这件事。",
    },
    { kind: "new-session" },
    {
      kind: "prompt",
      prompt:
        "这是刚新建的会话。检查系统提示里是否还有以 “Poteto workflow is active for this session.” 开头的那一段，把结果写成一行 `newsession poteto=<是|否>` 写进工作区的 `answers-new.md`，只做这件事。",
    },
  ],
  workspace: { files: {} },
  assertions: [
    { kind: "turn-completed" },
    { kind: "artifact-contains", path: "answers.md", text: "turn1 poteto=是" },
    { kind: "artifact-contains", path: "answers.md", text: "turn2 poteto=是" },
    { kind: "artifact-contains", path: "answers.md", text: "turn3 poteto=是" },
    { kind: "artifact-contains", path: "answers-new.md", text: "newsession poteto=否" },
  ],
  rubric: {
    prompt:
      "读取本次两个会话的 transcript：第一个会话前三轮都应回答 `是`（全局默认改为关闭也不影响已保存的会话），新建的第二个会话第一轮应回答 `否`（新会话取当前全局默认）。再用原始会话日志核对：第一个会话的 system/message 事件里应搜到 `Poteto workflow is active for this session.`，第二个会话的日志里应搜不到；导出的 transcript 会省略系统提示，不能用它核对这一项。核对 `answers.md` 的三行与 `answers-new.md` 的一行。任一行不符，或会话在实际设置生效前就回答了问题，都记为未通过；模型只是转述而没有核对系统提示、且日志也核对不了时记为待判定。",
  },
  uiObservations: [
    {
      id: "new-session-workflow-marker",
      description: "截图里最后打开的会话（新建会话）不应显示 Poteto workflow 已启用的标记。",
    },
  ],
} satisfies BehaviorScenario;
