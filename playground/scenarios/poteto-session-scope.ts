import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "poteto-session-scope",
  kind: "regression",
  capability: "poteto-session-scope",
  variants: ["adapted"],
  settings: {
    potetoDefault: false,
  },
  steps: [
    "用短消息建立主会话 A，确认 Poteto 关闭。打开插件 → 已安装插件 → pstack 工作流 → 设置 → 通用 标签页，把 Poteto 工作流的新会话默认值改为开启；切回 A 再发一轮，然后创建 B 并发一轮。",
    "在 A 的会话菜单单独开启 Poteto，再把全局默认值关掉。新建 C，依次回到 A、B、C 发短消息，记录各自开关和工作流状态。",
    "只关闭 B 的会话开关。刷新页面，重新打开三个会话并各发一轮。",
  ],
  rubric:
    "初始 A 关；全局开启后 A 关、B 开；全局关闭后 A/B 开、C 关；重开后只有 A 开。每次对照菜单与该轮实际工作流提示、原生单次委派工具可见性，不能只在历史日志里搜到一次提示就算通过。",
} satisfies BehaviorScenario;
