import { defineScenario } from "dsh-web-profile-playground";

import { pstackSettings } from "../targets.ts";

export default defineScenario({
  id: "poteto-checkpoint-compaction",
  dshHome: {
    files: pstackSettings({
      potetoCheckpoint: { contextPercent: 100, triggerTurns: 3, repeatTurns: 2 },
    }),
  },
  steps: [
    {
      text: "在同一主会话发短消息，确认已触发一次检查点。在刚提醒的轮次后手动压缩，核对压缩成功及当时的用户轮次。",
    },
    {
      text: "继续发送三轮短消息，保持占用低于阈值，对比压缩前后的实际提醒上下文与用户轮次。",
    },
  ],
  rubric:
    "成功压缩后前两轮无提醒，第三轮重新触发，而非沿用旧的两轮间隔。没有成功压缩或看不到各轮注入时记待判定。",
  targets: ["adapted"],
});
