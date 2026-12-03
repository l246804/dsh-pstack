import { MANUAL_SKILLS, type ManualSkillName } from "../skills/catalogue.ts";

const descriptions = Object.fromEntries(
  MANUAL_SKILLS.map((skill) => [`${skill.name}.description`, skill.description]),
) as Record<`${ManualSkillName}.description`, string>;

const en = {
  ...descriptions,
  label: "pstack skills",
  search: "Search scenarios or commands…",
  clearSearch: "Clear search",
  empty: "No matching skills",
  hint: "Choose a skill, add your question, then send.",
  unavailable: "The input is unavailable. Try again when it is editable.",
  insertFailed: "The draft changed. Choose the skill again.",
  "group.understand": "Understand code and explanations",
  "group.clarify": "Clarify goals and requirements",
  "group.resume": "Resume and learn from past work",
  "group.verify": "Check models and proofs",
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
} as const;

const zh = {
  label: "pstack 技能",
  search: "搜索场景或命令……",
  clearSearch: "清除搜索",
  empty: "没有匹配的技能",
  hint: "选中技能后，补充问题再发送。",
  unavailable: "当前输入框不可编辑，请在恢复后重试。",
  insertFailed: "草稿已变化，请重新选择技能。",
  "group.understand": "理解代码与解释",
  "group.clarify": "澄清目标与要求",
  "group.resume": "恢复上下文与复盘",
  "group.verify": "模型与证明检查",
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
} as const satisfies Record<keyof typeof en, string>;

export type SkillsKey = keyof typeof en;
export const skills = { en, zh } as const;
