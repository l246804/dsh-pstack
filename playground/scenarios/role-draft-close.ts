import type { BehaviorScenario } from "../runner/types.ts";

export default {
  id: "role-draft-close",
  kind: "regression",
  capability: "role-draft-close",
  variants: ["adapted"],
  steps: [
    "不发送模型消息。编辑两个角色，单独保存一个后关闭配置页；先取消放弃，再关闭并确认放弃。重新打开检查已保存值与未保存草稿。",
    "再次编辑两行。让其中一行的模型在保存前变为不可用，或在真实页面制造一次可核实的单行写入失败。批量保存后立即切到通用页并关闭，记录逐行结果。",
  ],
  rubric:
    "取消放弃保留草稿，确认放弃只丢弃未保存行。部分失败时保持弹窗、返回角色页，成功行已落盘，失败行保留草稿和错误。没有实测部分失败不能判为全部通过。",
} satisfies BehaviorScenario;
