import { defineScenario } from "dsh-web-profile-playground";

import { pstackSettings } from "../targets.ts";

export default defineScenario({
  id: "poteto-checkpoint-reminder",
  dshHome: {
    files: pstackSettings({
      potetoCheckpoint: { contextPercent: 100, triggerTurns: 3, repeatTurns: 2 },
    }),
  },
  steps: [
    {
      text: "以短消息建立 A，连续两轮只让模型回答不同的简单算式，保持上下文低于阈值。在插件 → 已安装插件 → pstack 工作流 → 设置 → 通用 标签页将检查点首次提醒改为第 2 轮、重复间隔改为 3。",
      screenshot: "after",
    },
    {
      text: "A 再发第 3、4 轮，重新打开 A 后发第 5 轮。新建 B 并连续发 5 轮。每轮单独发送，等上一轮结束。",
    },
    {
      text: "关闭 A 的会话 Poteto，再发两轮。逐轮核对实际请求中本轮注入的检查点，不把历史消息或常驻工作流提示当成提醒。",
    },
  ],
  rubric:
    "A 前五轮仅 3、5 提醒，B 仅 2、5 提醒；A 关闭后两轮均无。需有各轮请求上下文证据，缺失时记待判定。只看模型回答、计数或最后一次提醒不能证明时机正确。",
  targets: ["adapted"],
});
