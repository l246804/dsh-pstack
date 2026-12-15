import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "settings-close-save",
  kind: "regression",
  capability: "settings-close-save",
  variants: ["adapted"],
  steps: [
    "不发送模型消息。切换全局 Poteto 默认值并立即关闭配置页。重新打开，修改检查点输入框，在仍有焦点时直接关闭。逐次核对保存反馈、重开值及 settings.json。",
    "在该 worker 内暂停对设置目录的写入权限，再切换开关或修改检查点并立即关闭，核实关闭等待中的写入失败会留在通用页并显示错误，落盘值不变。等错误显示后再次关闭，确认已结束的开关保存失败不会额外阻止关闭，检查点草稿差异按放弃确认处理。恢复权限后重试并核对落盘；不要改动宿主用户配置。",
    "暂持该 worker 的 settings.json.lock 写锁。修改检查点，切到修复页后立即按 Esc，等写入超时后释放锁。检查自动返回的页签、错误可见性和文件原值。",
  ],
  rubric:
    "关闭时先等待进行中的写入。等待期间写入失败时留在通用页，无需手动滚动即可读到错误，落盘值不变，恢复权限重试可成功。已结束的开关保存失败不额外阻止关闭，检查点草稿差异按放弃确认处理。重开后对照页面和文件，未观察到等待或失败路径应标出待判定。",
} satisfies BehaviorScenario;
