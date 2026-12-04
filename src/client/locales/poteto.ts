/** Copy for the session poteto-mode switch. */

const en = {
  label: "Poteto workflow",
  description: "Keep the poteto-mode workflow in the system prompt on every turn.",
  failed: "Could not switch poteto mode: {message}",
  enabledLabel: "Poteto workflow is on",
  defaultLabel: "Default for new sessions",
  defaultDescription: "New sessions start with the Poteto workflow enabled.",
  agentTeamLabel: "Default Agent Teams for new sessions",
  agentTeamDescription: "New sessions start with Agent Teams enabled.",
  checkpointContextLabel: "Context usage threshold",
  checkpointContextDescription:
    "Trigger a checkpoint when the prompt uses at least this percentage of the model context window.",
  checkpointTriggerLabel: "First checkpoint after",
  checkpointTriggerDescription: "Also trigger when the session reaches this many user turns.",
  checkpointRepeatLabel: "Repeat every",
  checkpointRepeatDescription:
    "After the first checkpoint, remind again every this many user turns.",
  checkpointTurnUnit: "turns",
  checkpointLoadFailed: "Could not load settings: {message}",
  checkpointInvalid: "Enter a whole number in the allowed range.",
  shortcutLabel: "Toggle Poteto workflow",
  enabledNotice: "Poteto workflow enabled",
  disabledNotice: "Poteto workflow disabled",
} as const;

const zh = {
  label: "Poteto 工作流",
  description: "每轮把 poteto-mode 工作流保留在系统提示里。",
  failed: "切换 Poteto 模式失败：{message}",
  enabledLabel: "Poteto 工作流已开启",
  defaultLabel: "新会话默认开启",
  defaultDescription: "新建会话默认开启 Poteto 工作流。",
  agentTeamLabel: "新会话默认开启智能体团队协作",
  agentTeamDescription: "新建会话默认开启智能体团队协作。",
  checkpointContextLabel: "上下文占用阈值",
  checkpointContextDescription: "提示词占用达到模型上下文窗口的该百分比时触发检查点提醒。",
  checkpointTriggerLabel: "首次提醒",
  checkpointTriggerDescription: "会话达到该用户轮次数时也触发检查点提醒。",
  checkpointRepeatLabel: "重复提醒间隔",
  checkpointRepeatDescription: "首次提醒后，每隔这么多用户轮次再提醒一次。",
  checkpointTurnUnit: "轮",
  checkpointLoadFailed: "加载设置失败：{message}",
  checkpointInvalid: "请输入允许范围内的整数。",
  shortcutLabel: "切换 Poteto 工作流",
  enabledNotice: "Poteto 工作流已开启",
  disabledNotice: "Poteto 工作流已关闭",
} as const satisfies Record<keyof typeof en, string>;

export type PotetoKey = keyof typeof en;

export const poteto = { en, zh } as const;
