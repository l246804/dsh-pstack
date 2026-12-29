# 手动技能目录维护

快捷入口收录需要用户手动选择或触发的操作。插件内另有开关或设置页时照常登记。审计范围为生成树 `native/pstack/skills/` 与 `src/pstack-overrides/pstack/skills/` 合并后随包交付的 pstack 技能。

选择器选中技能后把 `/name` 插入草稿，发送时 DSH 检查 `user-invocable` 后直接注入技能正文，不受 `disable-model-invocation` 影响。因此不在菜单里的 `user-invocable` 技能也能手打 `/name` 触发；菜单收录决定的是哪些技能值得在选择器里提供可搜索、带分组和本地化说明的入口。

## 菜单复核流程

首次建立菜单或上游技能、引用、工作流来源变化导致 `vp run skills:check` 报错时，都走同一条流程：

1. 脚本初筛：运行 `vp run skills:screen`（等价于 `vpx scripts/manual-skills.ts --screen`）查看全部随包技能的初筛倾向（`exclude` / `review`）和初筛原因。初筛只按客观规则判断：`user-invocable: false` 排除，`principle-*` 原则条款建议不进菜单；其余技能一律进入 `review`，由 `poteto-mode/` 提及位置提供线索但不代替结论。`disable-model-invocation` 不作为排除依据。初筛不读取 `manual-skills.review.json`，未识别的 Principle 标题会在文本模式输出到 stderr（`--json` 模式放在 `warnings` 字段）。
2. Agent 全量建议：agent 读取全部随包技能的 `SKILL.md` 正文（含初筛 `exclude` 的项，确认硬规则与分类无误），对照初筛信号逐项给出「同意进菜单 / 排除 + 一句原因」建议，向用户汇报。新增技能重点判断是否为独立的用户操作；已有结论的条目确认原因是否仍符合当前正文。
3. 人工复审落盘：用户确认后，把每个随包技能写进 `scripts/manual-skills.review.json` 的 `accepted` 或 `rejected`（键为技能名，值为一句定稿原因），并同步其余两个字段（见下节）：`routingDigest` 取 `vpx scripts/manual-skills.ts` 文本报告末尾的 `Routing digest`，`indirect` 按当前跨技能引用核对。删除或改名的技能从所有记录中移除。
4. 同步菜单目录与本地化：按定稿的 `accepted` 名单更新 `src/client/skills/catalogue.ts` 的 `MANUAL_SKILLS`，使名单与 `accepted` 完全一致，`description` 保持上游原文并分配合适的 `group`。在 `src/client/locales/skills.ts` 同步各条目的 `purpose` 与中文完整 `description`，用途用一句话说明技能做什么、关键信息放在开头。已有随包描述变化时先读技能正文再核对各语言版本。
5. 运行检查：先跑 `vp run skills:check` 核对复核记录与目录一致，再跑 `vp run ci`。选择器条目或交互有变化时，按[客户端交互验证](../playground/docs/ui.md)检查搜索、悬浮和聚焦描述、触屏选择、键盘、窄屏以及草稿插入。

## `scripts/manual-skills.review.json` 字段

- `routingDigest`：对 `poteto-mode/` 的全部 Markdown 与 `indirect` 中 `from` 来源目录的 Markdown 求 sha256 摘要。工作流来源变化会使摘要不匹配，提示需重走复核。写回摘要本身不证明已复核，必须先确认路由和菜单决定。
- `indirect`：已复核的间接引用。当前 `principle-type-system-discipline` 引用 `typescript-best-practices`；检查要求 `from` 技能在 `poteto-mode/` 下被提及、`to` 技能在 `${from}/` 文档中被引用且 `reason` 非空。
- `accepted`：同意进菜单的随包技能，值为人工定稿的一句收录原因，名单与 `catalogue.ts` 的 `MANUAL_SKILLS` 完全一致。
- `rejected`：不进菜单的随包技能，值为人工定稿的一句排除原因。两表无交集，并集等于全部随包技能。

## 审计检查与报告

`vp run skills:audit`（即 `vpx scripts/manual-skills.ts`）读取 `scripts/manual-skills.review.json` 与 `MANUAL_SKILLS` 输出清单：每行打印 `menuDecision`（`accepted` / `rejected` / `unreviewed`）和对应原因，末尾打印计数和当前 `Routing digest`，错误打印到 stderr。

需要 JSON 时用 `vpx scripts/manual-skills.ts --json`（不要通过 `vp run skills:audit --json` 重定向，包管理器打印的命令横幅会混进 stdout）。JSON 报告顶层含 `routingDigest`、`errors`，每行含 `menuDecision`、`reason`、`potetoModeMentions`（`poteto-mode/` 下的文本提及位置）和 `indirectEvidence`（`indirect` 命中的引用位置）。提及与间接证据只作事实展示，不影响菜单决定。

审计强制以下检查：

- `accepted` 与 `rejected` 的每个键都是现有随包技能，每个原因去空白后非空，两表无交集，并集覆盖全部随包技能。
- `accepted` 与 `MANUAL_SKILLS` 完全一致。
- `MANUAL_SKILLS` 没有重名，每条上游 `description` 与目录一致，`user-invocable: false` 的技能不能留在名单。
- `routingDigest` 匹配，`indirect` 每条记录都有可达来源、实际引用和非空 `reason`，Principle 标题都能映射到随包技能。

`vp run skills:check`（`--check`）遇到错误以非零状态退出，已接入 `vp run ci`。菜单收录决定由人工复审做出，初筛和审计只列事实并强制记录完整一致。工作流会用到的技能（如 `no-comments`）只要用户也会独立发起，同样可以写入 `accepted`。目录覆盖和描述一致不等于技能执行验证，真实行为验证走 playground。
