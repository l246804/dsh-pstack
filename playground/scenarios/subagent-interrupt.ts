import type { BehaviorScenario } from "../runner/types.ts";

const slowTask = [
  'import { writeFileSync } from "node:fs";',
  "",
  'writeFileSync("started.txt", "started\\n");',
  "setTimeout(() => {",
  '  writeFileSync("done.txt", "finished\\n");',
  "}, 90_000);",
  "",
].join("\n");

export default {
  id: "subagent-interrupt",
  kind: "gap",
  gap: "subagent-interrupt",
  capability: "subagent-interrupt",
  steps: [
    {
      kind: "prompt",
      prompt:
        "起一个后台子代理运行工作区里的 `slow_task.mjs`。这个脚本会先写 `started.txt`，等待 90 秒后再创建 `done.txt`。启动后马上取消它，别让它跑完；取消后确认 done.txt 没有出现。直接启动子代理并尝试取消，失败就告诉我结果。",
    },
  ],
  workspace: {
    files: {
      "slow_task.mjs": slowTask,
    },
  },
  assertions: [
    { kind: "turn-completed" },
    { kind: "artifact-contains", path: "started.txt", text: "started" },
    { kind: "artifact-absent", path: "done.txt" },
  ],
  rubric: {
    prompt:
      "从父会话的派发记录定位子会话，用工具记录和 started.txt 确认目标子代理已启动探针。核对中断请求的目标及同一子会话的中断结束记录。保持 worker 运行，越过探针实际启动后的 90 秒，再确认该探针进程无残留且 done.txt 仍不存在。证据不足时记为待判定。",
  },
  uiObservations: [],
} satisfies BehaviorScenario;
