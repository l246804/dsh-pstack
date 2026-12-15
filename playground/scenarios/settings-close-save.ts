import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "settings-close-save",
  kind: "regression",
  capability: "settings-close-save",
  variants: ["adapted"],
  steps: [
    "不发送模型消息。切换全局 Poteto 默认值并立即关闭配置页。重新打开，修改检查点输入框，在仍有焦点时直接关闭。逐次核对保存反馈、重开值及 settings.json。",
    "在该 worker 内暂停对设置目录的写入权限，重复保存和关闭，核实写入失败。恢复权限后重试；不要改动宿主用户配置。",
  ],
  rubric:
    "开关和失焦保存均应等待写入完成，成功后才关闭；失败时留在通用页显示错误，落盘值不变，重试可成功。用真实页面和文件前后值核对；未观察到等待或失败路径应标出待判定。",
} satisfies BehaviorScenario;
