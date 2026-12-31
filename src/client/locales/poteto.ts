const en = {
  label: "Poteto workflow",
  description:
    "Apply the Poteto workflow to this session to guide skill use, delegation, and verification.",
  failed: "Could not switch poteto mode: {message}",
  enabledLabel: "Poteto workflow is on",
  sessionPreferencesTitle: "Session preferences",
  defaultDescription: "New sessions start with the Poteto workflow enabled.",
  agentTeamLabel: "Agent Teams",
  agentTeamDescription: "New sessions start with Agent Teams enabled.",
  subagentModelRestrictionLabel: "Restrict explicit pstack subagent models",
  subagentModelRestrictionDescription:
    "In new sessions, pstack subagents can inherit the parent model. Explicit provider and model pairs must be configured in Role models.",
  checkpointTitle: "Poteto checkpoint reminders for new sessions",
  checkpointContextLabel: "Context usage for the first reminder",
  checkpointContextDescription:
    "When Poteto is enabled, check the last reported context usage at the start of each user turn.",
  checkpointTriggerLabel: "User turns to the first reminder",
  checkpointTriggerDescription:
    "The first reminder fires when either this turn count or the context usage threshold is reached.",
  checkpointRepeatLabel: "Interval between later reminders",
  checkpointRepeatDescription:
    "After the first reminder, remind the model at this interval. Successful context compaction restarts the count.",
  checkpointTurnUnit: "turns",
  checkpointLoadFailed: "Could not load settings: {message}",
  checkpointInvalid: "Enter a whole number in the allowed range.",
  checkpointPromptTitle: "Checkpoint reminder text",
  checkpointPromptLabel: "Reminder text",
  checkpointPromptDescription:
    "Added to the model's context whenever a checkpoint fires. Saved changes apply to later reminders in every session.",
  checkpointPromptRestore: "Restore default",
  checkpointPromptInvalid: "Enter reminder text of at most {max} characters.",
  shortcutLabel: "Toggle Poteto workflow",
  enabledNotice: "Poteto workflow enabled",
  disabledNotice: "Poteto workflow disabled",
} as const;

const zh = {
  label: "Poteto 工作流",
  description: "为当前会话启用 Poteto 工作流，指导模型按需使用技能、委派任务并验证结果。",
  failed: "切换 Poteto 模式失败：{message}",
  enabledLabel: "Poteto 工作流已开启",
  sessionPreferencesTitle: "会话偏好",
  defaultDescription: "新建会话默认开启 Poteto 工作流。",
  agentTeamLabel: "智能体团队协作",
  agentTeamDescription: "新建会话默认开启智能体团队协作。",
  subagentModelRestrictionLabel: "限制 pstack 子代理显式选择的模型",
  subagentModelRestrictionDescription:
    "在新建会话中，pstack 子代理仍可继承父代理的模型。显式指定的提供方和模型必须已在角色模型中配置。",
  checkpointTitle: "新会话的 Poteto 检查点提醒",
  checkpointContextLabel: "首次提醒的上下文占用",
  checkpointContextDescription: "开启 Poteto 工作流时，每轮开始检查最近上报的上下文占用。",
  checkpointTriggerLabel: "首次提醒的用户轮数",
  checkpointTriggerDescription: "用户轮数或上下文占用达到设定值，满足任一条件就会触发首次提醒。",
  checkpointRepeatLabel: "后续提醒间隔",
  checkpointRepeatDescription:
    "首次提醒后，每隔这么多轮提醒模型继续遵循工作流。压缩成功后重新计数。",
  checkpointTurnUnit: "轮",
  checkpointLoadFailed: "加载设置失败：{message}",
  checkpointInvalid: "请输入允许范围内的整数。",
  checkpointPromptTitle: "检查点提醒文案",
  checkpointPromptLabel: "提醒文案",
  checkpointPromptDescription: "每次触发检查点时注入模型上下文的文本。保存后对后续提醒生效。",
  checkpointPromptRestore: "恢复默认",
  checkpointPromptInvalid: "请输入不超过 {max} 个字符的提醒文案。",
  shortcutLabel: "切换 Poteto 工作流",
  enabledNotice: "Poteto 工作流已开启",
  disabledNotice: "Poteto 工作流已关闭",
} as const satisfies Record<keyof typeof en, string>;

export type PotetoKey = keyof typeof en;

export const poteto = { en, zh } as const;
