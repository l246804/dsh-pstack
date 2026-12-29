import { MANUAL_SKILLS, type ManualSkillName } from "../skills/catalogue.ts";

const descriptions = Object.fromEntries(
  MANUAL_SKILLS.map((skill) => [`${skill.name}.description`, skill.description]),
) as Record<`${ManualSkillName}.description`, string>;

const en = {
  ...descriptions,
  label: "PStack skills",
  search: "Search by purpose or command…",
  clearSearch: "Clear search",
  empty: "No matching skills",
  hint: "Choose a skill, add your question, then send.",
  unavailable: "The input is unavailable. Try again when it is editable.",
  insertFailed: "The draft changed. Choose the skill again.",
  "group.start": "Start here",
  "group.understand": "Understand code and explanations",
  "group.clarify": "Clarify goals and requirements",
  "group.resume": "Resume and learn from past work",
  "group.verify": "Verify behavior and changes",
  "poteto-mode.purpose": "Start any non-trivial task with the full pstack workflow",
  "setup-pstack.purpose": "Configure models for pstack roles",
  "how.purpose": "Walk through code structure and flow",
  "why.purpose": "Explain why a decision was made",
  "teach.purpose": "Explain how and why a change works",
  "bro.purpose": "Put the last reply in plain language",
  "reframe.purpose": "Rewrite a brief with domain terms",
  "sharpen.purpose": "Add methods and checks to a prompt",
  "in-your-own-words.purpose": "Restate your goal and problem",
  "recall.purpose": "Recover context from recent work",
  "ketchup.purpose": "Catch up on session progress and calls",
  "reflect.purpose": "Turn session lessons into skill edits",
  "correct.purpose": "Prevent recurring agent mistakes",
  "statechart.purpose": "Visualize TLA+ models or Lean proofs",
  "automate-me.purpose": "Turn your work habits into a skill",
  "blast-radius.purpose": "Find and test effects beyond the diff",
  "no-prose.purpose": "Audit and prune agent instructions",
  "no-comments.purpose": "Strip comments before review",
  "ketchup-video.purpose": "Recap this session in a short video",
  "create-verification-skill.purpose": "Create a skill to test app behavior",
  "maintain-verification-skill.purpose": "Update app verification steps",
  "create-formal-verification-skill.purpose": "Set up formal checks for critical code",
  "maintain-formal-verification-skill.purpose": "Update formal checks after changes",
  "poteto-help.purpose": "Get help with setup and skills",
} as const;

const zh = {
  label: "PStack 技能",
  search: "搜索用途或命令……",
  clearSearch: "清除搜索",
  empty: "没有匹配的技能",
  hint: "选中技能后，补充问题再发送。",
  unavailable: "当前输入框不可编辑，请在恢复后重试。",
  insertFailed: "草稿已变化，请重新选择技能。",
  "group.start": "从这里开始",
  "group.understand": "理解代码与解释",
  "group.clarify": "澄清目标与要求",
  "group.resume": "恢复上下文与复盘",
  "group.verify": "验证行为与改动",
  "poteto-mode.purpose": "用完整的 PStack 工作流处理非简单的任务",
  "setup-pstack.purpose": "配置每个角色使用的模型",
  "how.purpose": "看懂代码结构和运行流程",
  "why.purpose": "解释设计选择与决策动机",
  "teach.purpose": "讲清改动怎么做、为何这么做",
  "bro.purpose": "用大白话重述上一条回复",
  "reframe.purpose": "用专业术语重写需求描述",
  "sharpen.purpose": "为任务提示补足做法和验收条件",
  "in-your-own-words.purpose": "复述目标和待解决的问题",
  "recall.purpose": "从近期工作恢复上下文",
  "ketchup.purpose": "回顾会话进展与待决事项",
  "reflect.purpose": "把会话经验落实到技能中",
  "correct.purpose": "防止智能体重复犯错",
  "statechart.purpose": "把 TLA+ 模型或 Lean 证明画成图",
  "automate-me.purpose": "把你的工作习惯写成技能",
  "blast-radius.purpose": "找出并验证改动的外部影响",
  "no-prose.purpose": "审查并精简智能体指引",
  "no-comments.purpose": "审查前清除代码注释",
  "ketchup-video.purpose": "用短视频回顾本次会话",
  "create-verification-skill.purpose": "创建验证应用行为的技能",
  "maintain-verification-skill.purpose": "校准应用的验证步骤",
  "create-formal-verification-skill.purpose": "为关键代码建立形式化验证",
  "maintain-formal-verification-skill.purpose": "随代码变更更新形式化验证",
  "poteto-help.purpose": "查看配置方法与技能用法",
  "poteto-mode.description":
    "Poteto 的智能体风格，强调简洁详实的回复、审慎使用子代理、去除 AI 腔的文字、简单的代码和经过验证的工作。适用于 poteto、/poteto-mode，或要求以这种风格工作时。",
  "setup-pstack.description":
    "在 DeepSeek Harness 中配置 PStack 各角色使用的模型。适用于 /setup-pstack、选择角色模型或推理强度，或查看共享预算设置时。",
  "how.description":
    "适用于“X 是怎么工作的”、修改前的代码走查，以及代码放置位置、归属和分层问题（“应该放在哪里”“由哪个包负责”“放在这一层是否合适”）。解释子系统架构、运行流程，帮助新人建立理解。要了解设计动机，请使用 why。",
  "why.description":
    "适用于“X 为什么这样工作”“当初为什么选 Y”、设计原理、回归历史、事后复盘或带数据支撑的判断标准。从提交记录和讨论中给出有出处的决策与取舍解读。要了解运行时行为，请使用 how。",
  "teach.description":
    "用平实的语言解释一项工作，让人真正理解。运行 how 和 why 技能，把它们的发现组织成清晰的解释。适用于“教我理解这个”“帮我真正理解 X”“给我解释这个改动或子系统”。",
  "bro.description": "用普通人能理解的语言重新表述上一条消息，不使用术语。",
  "reframe.description":
    "教用户用专业术语描述正在构建的东西，借鉴已解决相同问题的相邻领域的用语，再用这些词重写用户的描述。通过 /reframe 使用。",
  "sharpen.description": "让任务更深入，而非扩大范围，然后重写提示词。通过 /sharpen 使用。",
  "in-your-own-words.description":
    "用自己的话复述你所理解的用户目标，以及用户试图解决的问题。通过 /in-your-own-words 使用。",
  "recall.description":
    "根据自己的聊天历史、实时状态和共享记录（用户报告、先前的修复、事故），重建近期工作上下文，给出简洁的现状摘要。适用于开始或恢复工作前询问“回顾我在 X 上的工作”“帮我跟上进度”“我最近在做什么”“上次做到哪里了”。",
  "reflect.description":
    "从当前会话记录中提炼长期有用的经验，并将每项经验落实为对现有技能的具体修改。用户提出 reflect 时使用。",
  "correct.description":
    "找出智能体在这个仓库里反复犯的错误，并逐一消除再次犯错的可能。优先调整架构，其次用类型约束，再考虑在报错中指出修复方法的 lint，然后是测试，最后才写文档。证明每项检查都能拦住真实发生过的错误。每次用户纠正你时重复这一流程。通过 /correct 使用。",
  "statechart.description":
    "用 TLC 检查 TLA+ 模型，或检查 Lean 4 证明，并绘制为 Mermaid 图。对 TLA+ 报告最短错误路径；对 Lean 4 用通俗语言呈现引理关系图、证明树、缺口、失败步骤、原生代码和自定义公理。通过 /statechart 使用。",
  "automate-me.description":
    "适用于“自动化我的工作”“创建、更新或刷新我的 -mode 技能”“把我的偏好或工作方式整理成技能”，或希望智能体遵循用户工作方式的情况。通过 create-skill 和 unslop 起草或修订个人 -mode 技能，也可从近期会话记录中补充新的依据。",
  "blast-radius.description":
    "发布前找出改动可能在 diff 之外破坏的地方，并通过运行真实代码证明使它安全的关键事实，而非只写分析。适用于“X 的影响范围”“这可能破坏什么”，或审查一个让你不放心的小 diff。",
  "no-prose.description":
    "审查写给智能体的非结构化文本，将可强制执行的规则落实到代码、类型、lint 或测试中，再通过盲测消融精简剩余文本。通过 /no-prose 使用。",
  "no-comments.description":
    "派出 Comment Sicko 审查代码注释，修复其采纳的发现，并为声称的约束提供类型、测试或 lint 等固化方案。通过 /no-comments 使用。",
  "ketchup.description":
    "用平实的语言和小图示帮你跟上本次会话自上次发言后的变化，列出所有等你决定的事项，让你只看回复就能做决定。通过 /ketchup 使用。",
  "ketchup-video.description":
    "像 /ketchup 一样帮助用户跟上进度，用带字幕的短幻灯片视频呈现已发生的事情，并在视频下方以文字列出待决事项。通过 /ketchup-video 使用。",
  "create-verification-skill.description":
    "生成项目本地的验证技能，像用户一样操作应用，适用于任何语言、框架或平台。通过 /create-verification-skill、“为这个仓库创建操作技能”使用，或在项目没有脚本化方式验证 UI、CLI 或服务行为时使用。",
  "create-formal-verification-skill.description":
    "生成项目本地技能，用合适的验证工具，对缺陷代价最高而测试最难覆盖的代码做形式化验证，不限语言。通过 /create-formal-verification-skill、“对这个竞态做模型检查”“证明这个不变量”使用，或在并发、重试、状态机、解析器或不安全代码需要超出测试的验证时使用。",
  "maintain-verification-skill.description":
    "定期校准项目的验证技能和功能映射：为各功能并行阅读源码，在一个真实会话中操作所有功能，最多提交一个包含已验证修正的 PR。通过 /maintain-verification-skill 或“审查验证技能”使用。",
  "maintain-formal-verification-skill.description":
    "代码变更后，让项目的形式化验证重新与代码一致：找出涉及已验证代码的提交，更新模型、验证程序或性质以描述当前代码，重新运行，并说明每次失败源于验证内容过时还是代码缺陷。通过 /maintain-formal-verification-skill、“模型还符合代码吗”使用，或在合并、重构涉及已验证代码却未重新检查后使用。",
  "poteto-help.description":
    "引导用户完成 pstack 配置、使用 /poteto-mode，并为任务选择技能、playbook 或原则。输入 /poteto-help 并附上问题。",
} as const satisfies Record<keyof typeof en, string>;

export type SkillsKey = keyof typeof en;
export const skills = { en, zh } as const;
