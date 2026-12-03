import { MANUAL_SKILLS, type ManualSkillName } from "../skills/catalogue.ts";

const descriptions = Object.fromEntries(
  MANUAL_SKILLS.map((skill) => [`${skill.name}.description`, skill.description]),
) as Record<`${ManualSkillName}.description`, string>;

const en = {
  ...descriptions,
  label: "PStack skills",
  search: "Search scenarios or commands…",
  clearSearch: "Clear search",
  empty: "No matching skills",
  hint: "Choose a skill, add your question, then send.",
  unavailable: "The input is unavailable. Try again when it is editable.",
  insertFailed: "The draft changed. Choose the skill again.",
  "group.understand": "Understand code and explanations",
  "group.clarify": "Clarify goals and requirements",
  "group.resume": "Resume and learn from past work",
  "group.verify": "Verify behavior and changes",
  "group.help": "Help",
  "how.label": "Code walkthrough",
  "teach.label": "Teach",
  "bro.label": "Plain language",
  "reframe.label": "Reframe",
  "sharpen.label": "Sharpen",
  "in-your-own-words.label": "Confirm goals",
  "recall.label": "Recall",
  "reflect.label": "Reflect",
  "correct.label": "Correct",
  "statechart.label": "Model check",
  "automate-me.label": "Personal mode",
  "blast-radius.label": "Impact check",
  "ketchup-video.label": "Video recap",
  "create-verification-skill.label": "Create verification",
  "maintain-verification-skill.label": "Maintain verification",
  "create-formal-verification-skill.label": "Create formal checks",
  "maintain-formal-verification-skill.label": "Maintain formal checks",
  "poteto-help.label": "Help",
  "how.title": "Understand how this code works",
  "teach.title": "Learn about a module or change",
  "bro.title": "Explain the last reply more simply",
  "reframe.title": "Find the right words for my request",
  "sharpen.title": "Make my request more rigorous",
  "in-your-own-words.title": "Check that the agent understands my goal",
  "recall.title": "Pick up where I left off",
  "reflect.title": "Turn this conversation into skill improvements",
  "correct.title": "Prevent mistakes that keep recurring",
  "statechart.title": "Check a TLA+ model or Lean proof",
  "automate-me.title": "Capture my working habits in a skill",
  "blast-radius.title": "Check what a change could break",
  "ketchup-video.title": "Catch up with a short video",
  "create-verification-skill.title": "Create a skill to verify this app",
  "create-formal-verification-skill.title": "Create a formal verification skill",
  "maintain-verification-skill.title": "Update this app’s verification skill",
  "maintain-formal-verification-skill.title": "Bring formal verification up to date",
  "poteto-help.title": "Explore PStack with help",
} as const;

const zh = {
  label: "PStack 技能",
  search: "搜索场景或命令……",
  clearSearch: "清除搜索",
  empty: "没有匹配的技能",
  hint: "选中技能后，补充问题再发送。",
  unavailable: "当前输入框不可编辑，请在恢复后重试。",
  insertFailed: "草稿已变化，请重新选择技能。",
  "group.understand": "理解代码与解释",
  "group.clarify": "澄清目标与要求",
  "group.resume": "恢复上下文与复盘",
  "group.verify": "验证行为与改动",
  "group.help": "帮助",
  "how.label": "代码讲解",
  "teach.label": "系统讲解",
  "bro.label": "通俗解释",
  "reframe.label": "需求重述",
  "sharpen.label": "深化要求",
  "in-your-own-words.label": "目标确认",
  "recall.label": "恢复上下文",
  "reflect.label": "经验复盘",
  "correct.label": "纠正惯性错误",
  "statechart.label": "模型检查",
  "automate-me.label": "个人模式",
  "blast-radius.label": "影响范围",
  "ketchup-video.label": "视频回顾",
  "create-verification-skill.label": "创建行为验证",
  "maintain-verification-skill.label": "维护行为验证",
  "create-formal-verification-skill.label": "创建形式化验证",
  "maintain-formal-verification-skill.label": "维护形式化验证",
  "poteto-help.label": "使用帮助",
  "how.title": "看懂这段代码怎么运行",
  "how.description":
    "适用于“X 是怎么工作的”、修改前的代码走查，以及代码放置位置、归属和分层问题（“应该放在哪里”“由哪个包负责”“放在这一层是否合适”）。解释子系统架构、运行流程，帮助新人建立理解。要了解设计动机，请使用 why。",
  "teach.title": "系统理解一个模块或改动",
  "teach.description":
    "用平实的语言解释一项工作，让人真正理解。运行 how 和 why 技能，把它们的发现组织成清晰的解释。适用于“教我理解这个”“帮我真正理解 X”“给我解释这个改动或子系统”。",
  "bro.title": "把刚才的回答说得更易懂",
  "bro.description": "用普通人能理解的语言重新表述上一条消息，不使用术语。",
  "reframe.title": "找到准确描述需求的词",
  "reframe.description":
    "教用户用专业术语描述正在构建的东西，借鉴已解决相同问题的相邻领域的用语，再用这些词重写用户的描述。通过 /reframe 使用。",
  "sharpen.title": "让任务要求更深入、更严谨",
  "sharpen.description": "让任务更深入，而非扩大范围，然后重写提示词。通过 /sharpen 使用。",
  "in-your-own-words.title": "确认 AI 是否理解了我的目标",
  "in-your-own-words.description":
    "用自己的话复述你所理解的用户目标，以及用户试图解决的问题。通过 /in-your-own-words 使用。",
  "recall.title": "接着上次的工作继续",
  "recall.description":
    "根据自己的聊天历史、实时状态和共享记录（用户报告、先前的修复、事故），重建近期工作上下文，给出简洁的现状摘要。适用于开始或恢复工作前询问“回顾我在 X 上的工作”“帮我跟上进度”“我最近在做什么”“上次做到哪里了”。",
  "reflect.title": "把会话经验整理成技能改进",
  "reflect.description":
    "从当前会话记录中提炼长期有用的经验，并将每项经验落实为对现有技能的具体修改。用户提出 reflect 时使用。",
  "correct.title": "避免 AI 反复犯同样的错误",
  "correct.description":
    "找出智能体在这个仓库里反复犯的错误，并逐一消除再次犯错的可能。优先调整架构，其次用类型约束，再考虑在报错中指出修复方法的 lint，然后是测试，最后才写文档。证明每项检查都能拦住真实发生过的错误。每次用户纠正你时重复这一流程。通过 /correct 使用。",
  "statechart.title": "检查 TLA+ 模型或 Lean 证明",
  "statechart.description":
    "用 TLC 检查 TLA+ 模型，或检查 Lean 4 证明，并绘制为 Mermaid 图。对 TLA+ 报告最短错误路径；对 Lean 4 用通俗语言呈现引理关系图、证明树、缺口、失败步骤、原生代码和自定义公理。通过 /statechart 使用。",
  "automate-me.title": "把工作习惯整理成个人技能",
  "automate-me.description":
    "适用于“自动化我的工作”“创建、更新或刷新我的 -mode 技能”“把我的偏好或工作方式整理成技能”，或希望智能体遵循用户工作方式的情况。通过 create-skill 和 unslop 起草或修订个人 -mode 技能，也可从近期会话记录中补充新的依据。",
  "blast-radius.title": "检查改动可能影响哪些地方",
  "blast-radius.description":
    "发布前找出改动可能在 diff 之外破坏的地方，并通过运行真实代码证明使它安全的关键事实，而非只写分析。适用于“X 的影响范围”“这可能破坏什么”，或审查一个让你不放心的小 diff。",
  "ketchup-video.title": "用短视频回顾工作进展",
  "ketchup-video.description":
    "像 /ketchup 一样帮助用户跟上进度，用带字幕的短幻灯片视频呈现已发生的事情，并在视频下方以文字列出待决事项。通过 /ketchup-video 使用。",
  "create-verification-skill.title": "创建应用行为验证技能",
  "create-verification-skill.description":
    "生成项目本地的验证技能，像用户一样操作应用，适用于任何语言、框架或平台。通过 /create-verification-skill、“为这个仓库创建操作技能”使用，或在项目没有脚本化方式验证 UI、CLI 或服务行为时使用。",
  "create-formal-verification-skill.title": "创建形式化验证技能",
  "create-formal-verification-skill.description":
    "生成项目本地技能，用合适的验证工具，对缺陷代价最高而测试最难覆盖的代码做形式化验证，不限语言。通过 /create-formal-verification-skill、“对这个竞态做模型检查”“证明这个不变量”使用，或在并发、重试、状态机、解析器或不安全代码需要超出测试的验证时使用。",
  "maintain-verification-skill.title": "更新应用行为验证技能",
  "maintain-verification-skill.description":
    "定期校准项目的验证技能和功能映射：为各功能并行阅读源码，在一个真实会话中操作所有功能，最多提交一个包含已验证修正的 PR。通过 /maintain-verification-skill 或“审查验证技能”使用。",
  "maintain-formal-verification-skill.title": "让形式化验证与代码保持一致",
  "maintain-formal-verification-skill.description":
    "代码变更后，让项目的形式化验证重新与代码一致：找出涉及已验证代码的提交，更新模型、验证程序或性质以描述当前代码，重新运行，并说明每次失败源于验证内容过时还是代码缺陷。通过 /maintain-formal-verification-skill、“模型还符合代码吗”使用，或在合并、重构涉及已验证代码却未重新检查后使用。",
  "poteto-help.title": "查看 PStack 使用帮助",
  "poteto-help.description":
    "引导用户完成 pstack 配置、使用 /poteto-mode，并为任务选择技能、playbook 或原则。输入 /poteto-help 并附上问题。",
} as const satisfies Record<keyof typeof en, string>;

export type SkillsKey = keyof typeof en;
export const skills = { en, zh } as const;
