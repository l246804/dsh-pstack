import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "settings-tab-panels",
  kind: "regression",
  capability: "settings-tab-panels",
  variants: ["adapted"],
  steps: [
    "不发送模型消息。打开插件配置页，依次切换通用、推荐插件、角色模型、修复四个页签，核对每次显示的面板属于当前页签。",
    "用 DOM 检查四个页签的 aria-controls 均指向已挂载的 tabpanel，未选中的面板保持隐藏且内容不串页签。",
  ],
  rubric:
    "四个页签均可切换，且每个页签的 aria-controls 都有对应的已挂载面板；面板内容对应当前页签，不出现无面板、空面板或两个页签共用面板。用真实页面配合 DOM 检查或无障碍快照核对。",
} satisfies BehaviorScenario;
