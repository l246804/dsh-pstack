import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "poteto-checkpoint-pressure",
  kind: "regression",
  capability: "poteto-checkpoint-pressure",
  variants: ["adapted"],
  settings: {
    potetoDefault: true,
    potetoCheckpoint: {
      contextPercent: 1,
      triggerTurns: 100,
      repeatTurns: 3,
    },
  },
  steps: [
    "发短消息建立主会话，记录每轮结束后宿主上报的上下文占用。若未达 1%，在成本允许范围内请会话读取一段普通项目资料；不要触发压缩。",
    "记录首次上报达到阈值的轮次 N，再发四轮简短请求。按真实上报值和下一轮的请求上下文对照。",
  ],
  rubric:
    "未达阈值前和首轮不提醒；首次高占用后的 N+1 提醒、N+2 和 N+3 不提醒、N+4 再次提醒。若未能在 100 轮前观察到越线、发生压缩或缺少请求证据，记待判定。",
} satisfies BehaviorScenario;
