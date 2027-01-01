import { defineScenario } from "dsh-web-profile-playground";

import { pstackSettings } from "../targets.ts";

export default defineScenario({
  id: "agent-teams-session-scope",
  dshHome: {
    files: pstackSettings(),
  },
  profile: {
    patch: [
      {
        id: "agent-team",
        name: "@deepseek-ai/dsh-agent-team",
        config: { defaultEnabled: false },
      },
    ],
  },
  steps: [
    {
      text: "发短消息建立 A。打开插件 → 已安装插件 → pstack 工作流 → 设置 → 通用 标签页，开启智能体团队协作的新会话默认值，等保存生效后创建 B。对照 A、B 的会话开关和团队能力。",
      screenshot: "after",
    },
    {
      text: "单独在 A 开启 Agent Teams，关闭全局默认，再创建 C。切回 A、B、C 检查，然后只关闭 B 的团队开关。",
    },
    {
      text: "刷新后重新打开各会话，分别要求创建一项团队任务；没有团队能力时直接报告，不以普通文件代替。",
    },
  ],
  rubric:
    "A 初始关闭，全局开启后只有新建的 B 开；全局关闭后 A/B 开、C 关。重开后只有 A 开且能在团队面板和实际工具记录中核对任务，B/C 不具有团队能力。各会话的 Poteto 始终开启。",
  targets: ["adapted"],
});
