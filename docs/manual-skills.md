# 手动技能目录维护

快捷入口收录需要用户手动选择或触发的操作。插件内另有开关或设置页时照常登记。审计范围为生成树 `native/pstack/skills/` 与 `src/pstack-overrides/pstack/skills/` 合并后随包交付的 pstack 技能。

选择器选中技能后把 `/name` 插入草稿，发送时 DSH 检查 `user-invocable` 后直接注入技能正文，不受 `disable-model-invocation` 影响。因此不在菜单里的 `user-invocable` 技能也能手打 `/name` 触发；菜单收录决定的是哪些技能值得在选择器里提供可搜索、带分组和本地化说明的入口。

## 菜单复核流程

1. 脚本初筛：`vp run skills:screen`（等价于 `vpx scripts/manual-skills.ts --screen`，加 `--json` 输出 JSON）输出全部随包技能的初筛倾向（`exclude` / `review`）和初筛原因，以及 `poteto-mode/` 提及位置、`user-invocable` 等事实。脚本只按客观规则初筛：`user-invocable: false` 的技能排除，`principle-*` 原则条款建议不进菜单。`disable-model-invocation` 仅作事实展示，不作排除依据；提及只作事实，不作自动去向。
2. Agent 全量建议：agent 读取全部随包技能的 `SKILL.md` 正文（包括初筛建议 `exclude` 的，确认硬规则与分类无误），结合初筛信号逐项给出「同意进菜单 / 排除 + 一句原因」的建议并汇报给用户。
3. 人工复审落盘：人工复审决定后，将每个随包技能写入 `scripts/manual-skills.review.json` 的 `accepted` 或 `rejected` 映射。键为技能名，值为人工定稿的一句原因；两表无交集，并集等于全部随包技能。随后同步 `src/client/skills/catalogue.ts` 的 `MANUAL_SKILLS` 名单，使其与 `accepted` 完全一致（保持上游 `description` 原文与分组），并更新 `src/client/locales/skills.ts` 的 `purpose` 与中英完整描述。
4. 运行 `vp run skills:check` 和 `vp run ci` 验证。审计强制的检查见下一节。

## `scripts/manual-skills.review.json` 字段

- `routingDigest`：对 `poteto-mode/` 的全部 Markdown 与 `indirect` 中 `from` 来源目录的 Markdown 求 sha256 摘要。工作流来源变化会使摘要不匹配。阅读变化来源，重新确认路由和菜单决定后，再把 `--json` 报告中的摘要写回。摘要要求语义复核，不证明模型一定会执行技能。
- `indirect`：已复核的间接引用。当前 Type System Discipline 引用 `typescript-best-practices`；检查要求 `from` 技能在 `poteto-mode/` 下被提及，`to` 技能在 `${from}/` 文档中被引用，且 `reason` 非空。
- `accepted`：同意进菜单的随包技能，值为人工定稿的一句收录原因。
- `rejected`：不进菜单的随包技能，值为人工定稿的一句排除原因。它只记录决定，不参与工作流覆盖判断。

## 审计检查

`vp run skills:audit` 读取 `scripts/manual-skills.review.json` 与 `src/client/skills/catalogue.ts` 的 `MANUAL_SKILLS` 并输出报告。`--json` 输出完整 JSON；每项含 `menuDecision`（`accepted` / `rejected` / `unreviewed`）、`reason`、`potetoModeMentions` 和 `indirectEvidence`。

审计强制以下检查：

- `accepted` 与 `rejected` 的每个键都是现有随包技能；每个原因去空白后非空；两表无交集；并集覆盖全部随包技能。
- `accepted` 与 `MANUAL_SKILLS` 完全一致：名单里的技能都在 `accepted`，`accepted` 里的技能都在名单。
- `MANUAL_SKILLS` 没有重名；每条上游 `description` 与目录一致；`user-invocable: false` 的技能不能留在名单。
- `routingDigest` 匹配；`indirect` 每条记录都有可达来源、实际引用和非空 `reason`。

`--check` 遇到错误以非零状态退出，已接入 `vp run ci`。菜单收录决定仍由人工做出：初筛和审计只列事实并强制记录完整一致，不判断该不该收录。工作流会用到的技能（如 `no-comments`）只要用户也会独立发起，同样可以写入 `accepted` 进入菜单。真实行为验证走 playground。

## 随包技能变更时

1. 上游升级或本地替换文件的描述、调用配置、工作流引用发生变化时，运行 `vp run skills:audit` 并核对相关 diff。新增技能先运行 `vpx scripts/manual-skills.ts --screen`，按上面的流程逐项给出建议并交人工复审；删除或改名时同步 `scripts/manual-skills.review.json` 与 `src/client/skills/catalogue.ts`。
2. 工作流来源变化会使 `routingDigest` 不匹配。阅读变化来源，重新确认路由、`indirect` 与 `accepted`/`rejected` 决定，再把 JSON 报告中的摘要写入 `scripts/manual-skills.review.json`。
3. 手动技能记录在 `src/client/skills/catalogue.ts`，本地化用途、分组文案和完整译文在 `src/client/locales/skills.ts`。用途用一句话说明技能做什么，关键信息放在开头。随包描述或 `user-invocable` 变化时，先阅读技能正文，核对各已登记语言版本中的用途和描述，再更新目录。
4. 运行 `vp run ci`。调整布局或交互后，按[客户端交互验证](../playground/docs/ui.md)检查搜索、悬浮和聚焦描述、触屏选择、键盘、窄屏以及草稿插入。

目录覆盖和描述一致不等于技能执行验证。技能正文的行为与宿主能力要求仍需在上游升级审查中核对；真实模型验证另走 playground。
