import { defineScenario } from "dsh-web-profile-playground";

import { pstackSettings } from "../targets.ts";

export default defineScenario({
  id: "poteto-checkpoint-pressure",
  dshHome: {
    files: pstackSettings({
      potetoCheckpoint: { contextPercent: 1, triggerTurns: 100, repeatTurns: 3 },
    }),
  },
  workspace: {
    files: {
      "materials/context.md": `${"普通项目资料用于验证检查点提醒的上下文阈值。\n".repeat(1200)}`,
    },
  },
  steps: [
    {
      text: "发短消息建立主会话，记录每轮结束后宿主上报的上下文占用。若未达 1%，让会话读取工作区里的 `materials/context.md`，直到上报占用超过 1%；不要触发压缩。",
    },
    {
      text: "记录首次上报达到阈值的用户轮次 N，再发四轮简短请求。按真实上报值和下一轮的请求上下文对照。",
    },
  ],
  rubric:
    "未达阈值前和首轮不提醒；首次高占用后的 N+1 提醒、N+2 和 N+3 不提醒、N+4 再次提醒。N 取首次上报达到至少 1% 的用户轮次。若未能在 100 轮前观察到越线、发生压缩或缺少请求证据，记待判定。",
  targets: ["adapted"],
});
