---
name: decision-audit
description: 只读审计 PR、本地改动或整个仓库的决策记录，报告路由、状态、范围、锚点、取代与复核逾期发现，并附命令证据。
disable-model-invocation: true
---

# 审计决策记录

以只读方式报告需要人工关注的记录，不判断代码是否仍符合决策。每项发现都附上支持它的命令与实际输出；所有修改交给 `decision-write`。

## 1. 确定输入

接受 `mode`（`pr`、`local` 或 `full`，默认 `pr`）、用于计算改动集合的可选 `base`，以及用于替代计算所得改动集合的可选 `scope` 路径。

按[解析默认分支](../decision-write/references/land.zh.md#解析默认分支)流程解析 `<default-branch>`；该参考中的 `<base>` 在本技能中对应 `<default-branch>`。提交锚点检查、patch 标识恢复和复核历史都使用它。无法解析时，将这些检查标为 `Unverified`，继续独立检查。

只有 `pr` 或 `local` 模式且未提供 `scope` 时才解析 `<change-base>`。优先使用调用方的 `base`；否则 `pr` 使用 PR 基线，`local` 使用 `<default-branch>`。`<change-base>` 无法解析时，将该改动集合标为未核验，不影响对已解析默认分支的锚点检查。报告两个选中 ref 及任何解析失败的尝试。

按以下顺序定位 `<dir>`：

1. 使用调用方提供的记录或目录路径。
2. 否则，解析根目录 `AGENTS.md` 的 `## Project docs` 中的决策指针；目标为现存的 `<dir>/AGENTS.md` 时使用该目录。
3. 否则，检查 `docs/decisions/`、`docs/adr/` 和 `doc/adr/`。

报告选中的路径。仍有多个候选时，询问哪个是当前目录并等待。都不存在或没有记录时，报告这一正常结果并停止。

## 2. 收集证据

未提供 `scope` 时计算改动集合：

```bash
# pr
git diff --name-only "$(git merge-base HEAD <change-base>)"..HEAD

# local：相对基线的提交，加上工作区与暂存区
git diff --name-only "$(git merge-base HEAD <change-base>)"..HEAD
git status --porcelain=v1 --untracked-files=all
```

解析 `git status` 中的路径，重命名取目标路径。`full` 使用所有受 Git 跟踪的文件。锁文件、生成文件、快照和资源文件均保留参与范围匹配。仅应用调用方要求或项目约定明确的排除规则，并报告规则来源及最终集合。显式 `scope` 替换计算所得集合，但不改变针对 `<default-branch>` 的锚点校验。

存在 `<dir>/AGENTS.md` 和 `<dir>/README.md` 时读取；它们是约定而非记录。解析记录前先[选择约定](../decision-write/SKILL.zh.md#选择约定)。默认格式把 `Status`、`Date`、`Scope`、`Implemented-by`、`Review` 放在第一个 `## ` 标题之前；项目既定格式可能在其他位置存放对应信息。

对每条现行记录执行所有适用的检查；同一记录可以产生多项发现。缺少必需元数据时，仅将依赖它的检查标为 `Unverified`，报告缺口并继续独立检查。项目不记录某个前置概念时，将对应检查标为 `Not applicable`。格式不同本身不是缺陷或迁移理由。报告适用约定与检查项。默认 `Scope` 语法使用[匹配 Scope 路径](../decision-write/references/scope.zh.md)，否则使用项目匹配规则；保留匹配结果作为证据。

## 3. 执行检查

以下检查描述默认约定，按选定项目的字段名和含义执行；特别是，只有项目把接受与落地绑定时才执行 B 的成对检查。A、B、B′ 和 D 只用于非 `superseded` 记录；C 和 E 按下方说明执行。

**A——路由。** 对每条 `Scope` 匹配改动集合的记录，用一行报告标题、路径、匹配路径及改动集合证据。

**B——状态成对。** 使用下方的锚点结果，报告每个匹配行：

| Status | 锚点结果 | 发现 |
|---|---|---|
| `proposed` | 已核验 | 应改为 `accepted` |
| `accepted` | 待落地 | 缺少已核验的落地证据 |

`proposed` 带待落地锚点是正常情况，将记录归为待落地。已知匹配改动已合并而锚点仍为 `-` 时，检查该改动，报告候选落地更新及实现路径；不能仅凭状态元数据认定记录已落实。`accepted` 带待落地锚点属于状态成对发现。带未核验锚点时归入 `Unverified`，不归入 B 或 C。

**B′——范围失效。** 约定明确记录约束当前实现时，对 `Scope` 中所有 glob 都不匹配现存文件的每条 `accepted` 记录，报告路径与 glob 检查证据，并询问是决策已过时还是范围写错。

**C——锚点断裂。** 对每条非 `superseded` 记录的每个 `Implemented-by` 值，按证据分类：

| 值 | 校验 | 结果 |
|---|---|---|
| `-` 或缺失 | 无 | 待落地 |
| `PR #N` | `gh pr view N --json state,files` | `MERGED`：继续下方检查；`OPEN`：待落地；`CLOSED`：C；其他：未核验 |
| `commit:SHA` | `git merge-base --is-ancestor SHA <default-branch>` | 退出码 0：继续下方检查；1：C；其他：未核验 |
| 任意值 | 命令不可用、认证失败或对象无法读取 | 未核验 |

对已合并 PR 或祖先提交，收集[实现路径](../decision-write/references/land.zh.md#实现路径)。应用[历史实现路径](../decision-write/references/scope.zh.md#历史实现路径)：“已核验”要求直接或经有证据的映射命中范围，且至少一个路径在实现当时的决策目录之外。附上重命名证据。证据不可用或关系无法判定时归为未核验；已完成检查却不满足任一要求时报告 C。

报告提交丢失前，读取[恢复被改写的提交](references/recover-commit.zh.md)；只要其对象仍可用，就尝试恢复 patch 标识。

**D——复核逾期。** 仅在 `full` 模式，按仓库的复核日期约定判断。“最近复核日期”只提供上下文；只有约定给出截止日或复核周期时才判断逾期。约定未定义时，将本项标为未核验。对每条逾期记录，收集决策日期以来匹配 `Scope` 的改动：

```bash
date +%F
git log --since=<Date> --format=%H <default-branch> --
```

按实现路径流程列出每个提交的路径，先用选定的匹配器筛选，再计数；记录的 `Scope` 是匹配器输入，不是 Git pathspec。附上匹配提交的数量和最新主题（如有）。超过约定期限本身就是发现，即使没有匹配改动；建议人工复核，并按约定更新日期。

**E——取代记录。** 对每条现行 `superseded` 记录，在 `Superseded-by` 缺失、无法解析到 `<dir>` 内的记录，或没有 ` — <原因>` 文本时报告。建议补上替代记录路径和一句原因。

## 4. 报告与裁剪

每条现行记录都必须归为待落地、无发现、未核验、带一项或多项发现，或没有适用检查。检查字母含义：A 路由、B 状态、B′ 范围失效、C 锚点断裂、D 复核逾期、E 取代记录；报告中要写出可读名称，不要只写字母。按 `C`、`B`、`B′`、`E`、`D`、`A` 排列；同类中匹配文件更多的在前。

按模式裁剪：
- `pr`：最多 15 项发现，随后给出省略数量。
- `local`：最多 8 项发现，其中 A 类最多 3 项。
- `full`：不裁剪，报告每类计数，包括零。

用表格报告，先总览后明细。

**处置总览。** 每种结果一行，列出对应记录：

| 结果 | 数量 | 记录 |
|---|---|---|
| 待落地 | <n> | <路径或 `-`> |
| 无发现 | <n> | <路径或 `-`> |
| 未核验 | <n> | <路径或 `-`> |
| 有发现 | <n> | <路径或 `-`> |
| 无适用检查 | <n> | <路径或 `-`> |

`full` 模式下，再补每个类别的计数，用可读名称，即使为零。

**发现明细。** 每项发现一行，类别写可读名称：

| 类别 | 记录 | 问题 | 证据 | 建议 |
|---|---|---|---|---|
| 锚点断裂 (C) | docs/decisions/2026-08-14-use-postgres.md | `commit:3f9a1c2` 不在历史中 | `git merge-base --is-ancestor 3f9a1c2 origin/main` 退出码 1 | 改用 `commit:8ff9f762`（patch-id d064e03f4e53） |

每项发现都要有「证据」。

**元数据缺口与检查覆盖。** 不放进发现明细，每个缺口、未核验项或不适用项各占一行。只有适用检查均完成时，才能报无发现：

| 类型 | 记录 | 原因 | 证据 |
|---|---|---|---|
| 元数据缺口 | docs/decisions/2026-08-01-x.md | 缺少项目要求的 `Review`，其他检查继续 | 约定与头部解析 |
| 未核验 | docs/decisions/2026-08-14-use-postgres.md | `gh` 未认证 | `gh pr view 42` 失败 |

没有现行记录带发现时明确说明。`gh` 缺失或未认证时，将 PR 锚点标为未核验，继续其他检查。所有修改都交给 `decision-write`；仅在决策目录或根指针缺失时建议使用 `/setup-project-docs`。
