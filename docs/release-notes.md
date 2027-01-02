# 发布说明

发布说明帮助使用者决定是否升级、如何迁移，也是升级后插件弹窗、GitHub Release 和 git 归档的共同数据源。

本流程遵守 [ADR-0005](./adr/0005-confirm-release-notes-before-tagging.md) 的核心纪律：正文由 agent 在会话中根据提交、产物差异和相关 ADR 归纳，维护者逐条确认后才提交。缺少目标版本的合规归档会阻止发布。脚本不生成正文，只做格式与对齐校验、发布门禁检查和 GitHub Release 正文组装。整体设计与弹窗决策见 [ADR-0022](./adr/0022-ship-release-notes-and-prompt-after-upgrade.md)。

## 文件与生命周期

- 遵循 [ADR-0004](./adr/0004-drive-localization-from-registered-locales.md) 与根 README 惯例：英文主文档无后缀，其他已登记语言加后缀（简体中文为 `.zh`），与 `src/release-notes/format.ts` 的 `RELEASE_NOTES_LANGUAGES` 一致。新增语言时同步登记、归档模板和发布校验，不在流程文档里写死语言数量。
- 发布说明直接写在归档目录 `docs/releases/`，不再使用根目录确认稿：
  - 英文：`docs/releases/<version>.md`（如 `0.8.0.md`）
  - 中文：`docs/releases/<version>.zh.md`（如 `0.8.0.zh.md`）
  - 文件名不含 `v`，也不建 `index.json`（Host 运行时直接扫描 `docs/releases/` 目录）。
- 按版本号与 `package.json.version` 的大小关系区分生命周期：
  - **已发布归档**（版本号 `<= package.json.version`）永不修改、永不删除。仓库允许个别历史归档只有 `.md` 没有 `.zh.md`，插件显示英文并提示缺少所选语言；本次补录及今后新写的归档必须双语齐全。
  - **未发布草稿**（版本号 `> package.json.version`）在发布前若有新提交或修改意见，原地修订这两份文件、重新向用户确认并提交。
  - `docs/releases/` 同时最多存在**一份**未发布草稿版本，英文与中文成对出现。

### 发布命令

执行 `vp run release <version>`（例如 `vp run release 0.8.0`）：

1. `scripts/release.sh` 先调用 `node scripts/release-notes.ts --pending-version` 做前置检查：
   - `docs/releases/` 中版本号 `> package.json.version` 的未发布草稿版本必须恰好 1 个，记为 `V`。
   - `docs/releases/<V>.md` 与 `<V>.zh.md` 都存在，通过格式与双语对齐校验，已被 git 跟踪，且没有 staged 或 unstaged 改动（相对 `HEAD` 的 `git diff HEAD --` 为空）。
   - 命令行首参未指定发布目标（无参或以 `-` 开头）时，脚本自动把精确版本 `V` 追加给 `bumpp`。
   - 首参或 `--release` 指定了目标版本时，去掉前导 `v` 后必须等于 `V`；传入 `patch`、`minor`、`major`、`prompt` 等相对类型会报错退出并提示改用 `vp run release <V>`。
   - `--help`、`-h`、`--version`、`-v` 直接透传给 `bumpp`。
2. `bump.config.ts` 的 `bumpp` `execute` 钩子在创建 release commit 和 tag 前二次校验 `docs/releases/<newVersion>.md` 与 `.zh.md` 已提交且格式、对齐合规，并把兼容表、历史归档、README 徽标与目标版本归档放进同一个 release commit 和 tag。归档正文在写作阶段已定稿提交，bumpp 不改写它们。
3. tag 创建后没有任何删除文件或 `chore(release): remove released notes` 的清理提交。发版提交历史保持线性干净，归档文件永久留在 `docs/releases/`。

### 本地演练

执行 `vp run release <version> -- --dry-run` 做零副作用演练。它执行与正式发版相同的草稿唯一性、双语对齐、已提交和版本匹配门禁，并预演目标版本会生成的兼容表分组与 commit/tag/push 计划，**不调用 bumpp、不修改任何文件、不执行任何 git 写命令**。

不要用 `bumpp --no-commit` 做本地演练。bumpp 12 的 `tag` 和 `push` 默认开启，只要其中任一为真，`normalizeOptions` 仍会生成 commit 和 tag，并在钩子执行前改写 `package.json`。

## 三个出口与插件内交互

### GitHub Release

`.github/workflows/release.yml` 在 tag 上先检查 `docs/releases/<version>.md` 与 `<version>.zh.md` 存在且非空，并用 `pnpm run release-notes:check` 做归档全量校验，同时核对 tag 版本与 `package.json.version` 一致。npm 发布成功后运行 `pnpm run release-notes:github -- <临时文件>` 生成单页双语正文，再作为 `gh release create/edit --notes-file` 的正文（workflow 的 `run:` 步骤没有全局 `vpx`，统一走 `pnpm run` 以便带上 `node_modules/.bin`）：

- 顶部写 `**English** · ` 加指向简体中文归档的链接（链接文字 `简体中文`，URL 为 `package.json` `repository` 推导出的仓库地址下的 `blob/v<version>/docs/releases/<version>.zh.md` 路径，由脚本生成），随后放英文正文原文。
- 末尾用 `<details><summary>简体中文</summary>` 折叠中文正文原文。
- 脚本把正文中的仓库相对链接改写为 `<仓库地址>/blob/v<version>/...` 绝对链接（保留 `#` 锚点和行号）。

### npm 包与 Host 服务

`package.json` 的 `files` 包含 `"docs/releases"`，归档随 npm 包分发。Host 的 `PstackReleaseNotesService`（`src/release-notes-service.ts`，Remote 命名空间 `pstackReleaseNotes`，方法 `getReleaseStatus` / `readReleaseNotes` / `acknowledgeRelease`）行为如下：

- 启动时缓存包根 `package.json.version` 作为 `activeVersion`，运行期不重读磁盘版本号。这样在线更新先替换磁盘包而进程尚未重启（无 HMR）时，不会把磁盘新版本误当成当前运行版本提前弹窗。
- 扫描包根 `docs/releases/` 得到版本列表和各语言可用性（`getReleaseStatus`）。
- `readReleaseNotes` 返回正文前用 `rewriteReleaseLinksForVersion` 把相对链接改写为对应 tag 的绝对链接（仓库地址读自 `package.json` 的 `repository`），保留 `#锚点` 与 `#L10-L20` 行号。原因是宿主 `MarkdownText` 只把 http(s) 链接渲染成可点击的 `<a>`，相对链接会被当作普通文字渲染，点击不了。

### 升级自动弹窗与手动回看

Client 代码位于 `src/client/release/`（装配在 `src/client/index.ts`），行为契约如下：

- **触发条件**：`lastSeenReleaseVersion`（存于 `$DSH_HOME/pstack/settings.json`，跨 profile 共享）小于 `activeVersion`，且区间内至少有一个版本有归档说明。
  - 首次安装（从未有 `lastSeenReleaseVersion`，且本地 `$DSH_HOME/pstack/` 下 `settings.json` 和 `models.json` 都不存在）：静默把 `lastSeenReleaseVersion` 记为当前版本，不弹窗。`settings.json` 只在修改 Poteto 全局设置时写入，`models.json` 只在保存角色配置或迁移旧角色配置时写入。两者都不存在表示本地没有留下插件设置或角色配置痕迹，按新装环境静默记基线，不弹窗打扰。
  - 老用户首次升级到带弹窗的版本（`lastSeenReleaseVersion` 不存在，但 `settings.json` 或 `models.json` 至少有一个存在）：只展示当前版本说明，不虚构起始版本。
- **弹窗形态与让路**：挂在 `shell.overlay` 插槽，使用宿主 `Modal`、`SegmentedTabs` 和 `MarkdownText`。有其他弹窗（包括宿主提示刷新页面的弹窗、安装进度弹窗、预算或修复对话框）打开时让路，等其他弹窗关闭后再弹。
- **关闭语义**：
  - 「知道了」调用 `acknowledgeRelease` 持久写入 `settings.json` 的 `lastSeenReleaseVersion`。Host 拒绝非当前 `activeVersion` 或比已记录版本旧的回执，防止旧标签页覆盖新状态。
  - 「稍后再看」、X、Esc、点击遮罩只写入当前标签页的 `sessionStorage`，不写 `settings.json`。因此刷新当前页面不再弹，重开标签页或重启浏览器后仍会再提示，直到点「知道了」。
- **单版本与切换布局**：升级弹窗与插件「设置」页签的「发布说明」标签页共用同一个单版本阅读器，顶部只有一行工具条：
  - 弹窗主标题固定为「发布说明」/ `Release notes`，不带版本号。
  - 工具条左侧是宿主 `Button variant="outline"` 包裹的版本按钮（内部 16px 加粗版本号 `v0.7.1` + 右侧下拉箭头，与设置弹窗下拉按钮同款描边圆角，点击弹出宿主 `Menu` 列出所有已归档版本，当前版本带标签）。升级自动弹窗且当前显示的就是刚升级到的版本时，按钮后紧跟浅灰小字 `自 vX 更新`（不单独占一行；切到历史版本时隐藏）。`fromVersion` 为空（老用户首次升级到此功能）时显示 `当前版本` / `Current release`。
  - 工具条右侧是一个 outline 小按钮：中文正文显示 `English`，英文正文显示 `中文`；点击只切换本组件的正文语言，不修改 DSH 全局语言偏好。缺所选语言正文时回退另一语言并提示一行小字。工具栏与正文滚动区分离：只有工具栏下方的正文容器（`.pstack-release-body`）滚动，工具栏不会随正文滚动也不会让文字穿透。正文容器统一设 `max-height: min(560px, 65dvh)`，外层（内联标签页或升级弹窗）随内容自然撑开，工具栏和弹窗底部按钮都不在正文滚动区内，长文切换时不会跳动。升级弹窗底部左侧放指向该版本 GitHub Release 的 `GitHub Releases` 链接（使用宿主 `--dsw-alias-link` 链接色）。
  - 正文只展示所选版本的完整内容（导语 + 各小节全部展开），归档正文内不写版本标题。正文把归档 `.md` 原文整篇交给宿主 `MarkdownText`，按默认 `body` 排版渲染，不拆分小节、不替换标题 emoji、也不覆盖宿主排版，小节标题和正文与归档原文一致，emoji 由宿主系统字体渲染。
- **跳级升级提示**：只展示当前版本的正文，不自动合并被跳过的版本；但在「版本菜单」里，被跨过的 `(fromVersion, activeVersion)` 区间中凡含「升级与迁移」小节的版本，菜单项旁标有「需迁移」/ `Migration` 琥珀色标记。正文上方永远不放额外提示块。
- **手动回看**：插件详情页「设置」页签中 `PstackConfigPage` 的「发布说明」标签页复用同一组件（无 `contextHint` 小字，默认选最新/当前版本，可点 `▾` 菜单切换任意已归档版本）。详情页头部不加额外按钮。

## 正文格式契约

格式与对齐由 `src/release-notes/format.ts` 的 `validateReleaseNotes` 和 `compareReleaseNotesAlignment` 强制。

### 整体结构

- 不写 YAML frontmatter；禁止 `#`、`##` 标题和 `####` 及更深标题；不写版本号标题。
- 第一行开始是 2–4 句无标题导语段：点出最重要的 1–2 项变化，并明确写一次是否需要先升级 DSH。原「概要」与「兼容基线」不再单独设小节。
- 导语之后按需放 `###` 小节。空节必须整节省略，非空小节严格按下列顺序排列，标题文字与 emoji 精确匹配：

| 顺序 | 英文 `###` 标题 | 中文 `###` 标题 | 内容与 routing |
| --- | --- | --- | --- |
| 1 | `### ⚠️ Upgrade and migration` | `### ⚠️ 升级与迁移` | 破坏性变更、手动迁移步骤、DSH / Node / 上游 pstack 基线要求变化（`dsh` scope 只允许出现在本节） |
| 2 | `### ✨ Added` | `### ✨ 新增` | 用户可感知的新能力（`feat`） |
| 3 | `### 🔄 Changed` | `### 🔄 变更` | 已有功能的行为、交互或默认值变化 |
| 4 | `### 🐛 Fixed` | `### 🐛 修复` | 仅终端用户可感知的问题修复；本轮新能力自身的修正并入该能力或内部条目 |
| 5 | `### 🛠️ Internal` | `### 🛠️ 内部` | 所有内部或维护者向变更统一归此节（不论 `feat`、`fix`、`refactor`），条目不再写「（维护者）」后缀 |
| 6 | `### 💛 Credits` | `### 💛 鸣谢` | 外部贡献者，写 `- @<login> (#<PR>)`（中英统一半角括号） |

### 条目与 scope 词表

普通条目（非 Credits）格式：

- 英文：`- **<scope>**: <一句话变化> <一至两句影响/原因/用法>`，scope 后用半角冒号加空格。
- 中文：`- **<scope>**：<一句话变化> <一至两句影响/原因/用法>`，scope 后用全角冒号（解析器同时接受半角 `:` 和全角 `：`，规范按语言固定）。
- `<scope>` 取自固定词表，粗体、小写英文、不带反引号。工具名、命令、配置键在正文里用反引号。
- 原因或迁移步骤可另起一层缩进子项（`  - 原因：...` 或 `  - Reason: ...`），也可直接写在条目正文里。子项不单独计数，中英两份的子项跟随各自条目。

Scope 词表与允许小节（对应 `SCOPE_ALLOWED_SECTIONS`）：

| Scope | 允许小节 | 适用边界 |
| --- | --- | --- |
| `skills` | `upgrade`、`added`、`changed`、`fixed` | 随包技能内容、技能命令本身的行为与用法、手动技能菜单中的技能项及分组 |
| `poteto` | 同上 | Poteto 工作流开关、系统提示、检查点提醒、Poteto 模式下的模型发现与原生委派限制、旧日志修复行为 |
| `roles` | 同上 | 角色模型路由配置、角色文件读写与保存行为、角色目录对角色的识别 |
| `models` | 同上 | `pstack_models` 模型目录发现、可用提供方/模型/推理档位列表 |
| `subagent` | 同上 | `pstack_subagent`、`pstack_interrupt` 工具契约、子代理调度、委派深度与委派工具 schema |
| `presets` | 同上 | Agent 预设可用性与行为、推荐/可选插件列表与启用管理 |
| `ui` | 同上 | 设置页签、设置面板、确认框、按钮图标/文案折叠/宽度/焦点等界面交互表现 |
| `config` | 同上 | 全局配置文件目录与迁移、跨进程写锁、设置文件读写与缓存一致性 |
| `dsh` | 仅 `upgrade` | DSH、Node.js、上游 pstack 运行要求基线变化；先升级提示写在这里 |
| `playground` | 仅 `internal` | 验证场目标、场景、权限预设、容器与取证文档 |
| `native` | 仅 `internal` | 上游钉定、native 生成器内部实现、上游同步工具链 |
| `release` | 仅 `internal` | 发布脚本、版本与兼容表同步逻辑、`upstream-watch` 等发布周边脚本 |
| `ci` | 仅 `internal` | CI workflow、PR 门禁检查项与发布流水线配置 |
| `deps` | 仅 `internal` | 依赖 catalog、lockfile、构建或类型依赖版本对齐 |
| `docs` | 仅 `internal` | 纯仓库文档、README、贡献指南与截图（不改变随包技能用法的文档） |
| `repo` | 仅 `internal` | 仓库级提交钩子、仓库维护规范、跨目录工程约定 |

边界规则：

- `docs` 只用于纯仓库文档和 README；改动改变了随包技能的用法或指令时归 `skills`。
- `native` 适配生成器的内部修复归 `internal` 下的 `native`（如 `0.7.0` 的 CRLF 生成器修复）。只有当它改变了用户拿到的技能行为时，才另在 `🔄 变更` 写一条用户视角影响，不重复刷屏。
- 拿不准用户向归哪个 scope 时按用户感知入口归类：菜单分组与技能说明归 `skills`，弹窗宽度或按钮换行归 `ui`，推荐插件下架归 `presets`。

### 鸣谢规则

- 只列真人外部贡献者：排除仓库 owner、当前 `gh` 账号、`author.is_bot` 为真的账号，以及仓库 agent 账号 `dsh-pstack`、`pstack-agent`。
- 统一写 `- @<login> (#<PR>)`，中英都用半角括号，一个 PR 一行，方便中英逐行 1:1 对齐。
- 没有 PR 的直接提交在无法确认 GitHub 账号时写 `- <姓名>`，不凭姓名猜测账号；中英两份放在相同位置、数量一致。

### 双语对齐

`compareReleaseNotesAlignment` 逐条校验：

- 两份的非空小节集合与顺序完全一致。
- 每个对应小节的条目数相同（Credits 条目数也必须相同）。
- 每个对应小节中相同位置条目的 `scope` 完全相同（Credits 条目 scope 均为 `undefined`）。

### 链接与 HTML

- 正文不要写任何 HTML 标签。阅读器的 `MarkdownText` 不设置 `omitHtml`，正文里的原始 HTML 会按纯文本显示；`<details>` 只由 CI 组装脚本加在外层。
- 引用本仓库文件（如 ADR、工具定义）时写相对于 `docs/releases/` 的相对链接，例如 `../adr/0013-share-pstack-home-across-profiles.md` 或 `../../src/subagent.ts`。维护文档禁止写本仓 `blob/` 绝对链接，`tests/documentation.test.ts` 会报错；也不要写 `https://github.com/l246804/dsh-pstack/tree/...` 或 `raw/...` 自仓链接。
- 所有相对链接的目标文件与 `#` 锚点必须在当前仓库真实存在（`tests/documentation.test.ts` 检查）。补录历史版本时还要注意：导出和弹窗会把链接钉到 `v<version>` tag，因此链接目标在该 tag 中也必须存在，不要用只在后续提交才新增的文件路径；原文指向旧 commit 且当前路径已失效的链接直接删掉，保留文字事实。
- 正文中任何位置都不得残留字面字符串 `待确认`、`TODO` 或 `TBD`（`PLACEHOLDER_PATTERN` 按子串匹配，`等待确认` 不含连续 `待确认` 不受影响）。

## 确认流程

1. **确认目标版本与变更范围。** 起草前与用户确认拟发布目标版本号 `V`（精确 SemVer，含预发布如 `0.8.0-rc.1`）。用 `git describe --tags --abbrev=0 --match 'v[0-9]*'` 取上一 tag，HEAD 正在该 tag 时停止。读 `git log --no-merges <上一 tag>..HEAD` 的标题、正文与关键 diff，核对 `src/dsh.md`、`native/upstream.lock.json` 与 `package.json` 的 `engines`。若 `docs/releases/<V>.*` 已存在且 `V <= package.json.version`（已发布），必须停止并要求换版本号，不得改写已发布记录。若 `docs/releases/` 已存在另一个 `> package.json.version` 的草稿版本，先与用户确认合并或移除它，保证同一时刻只有一份未发布草稿。
2. **PR 与鸣谢取证。** 从提交标题和正文提取 `#<PR>`，运行 `gh pr view <PR> --json number,author,state,mergeCommit` 确认 PR 为 `MERGED` 且合并提交在 `<上一 tag>..HEAD` 范围内（如 `git merge-base --is-ancestor <mergeCommit> HEAD`），再取 `author.login` 与 `author.is_bot`。用 `git log --no-merges --format='%an <%ae>%n%(trailers:key=Co-authored-by,valueonly)' <上一 tag>..HEAD` 补直接提交者与 `Co-authored-by`，按身份去重，并排除 owner、当前 `gh` 登录账号、`bot` 与仓库 agent（`dsh-pstack`、`pstack-agent`）。`gh` 不可用时用提交作者代替，并向用户说明账号取证限制。
3. **先中文后英文，逐条确认。** 按「性质分小节、scope 分模块」把变更拆成独立条目起草中文。原因必须有上游做法、平台限制、ADR 或用户确认依据，不明处先在草稿中标出并向用户问清，不自行补写。中文逐条确认后，再逐条对等翻译英文，保持小节集合与顺序、每节条目数、对应位置 scope 和 Credits 行数一一对应，不增减事实。把中英两份对照给用户确认后，写入 `docs/releases/<V>.md` 与 `docs/releases/<V>.zh.md`，运行 `vp run release-notes:check` 通过后提交。
4. **发布前增量复核。** 发布前若又有新提交合入，重新核对 `<上一 tag>..HEAD` 范围与增量 diff，原地修订这两份未发布草稿、重新向用户确认并提交，确认 `git status` 干净且 `V > package.json.version` 后，执行 `vp run release <V>`。

### 写入前自检清单

标 `[自动]` 的项目由 `vp run release-notes:check`（`scripts/release-notes.ts --check`）、`release.sh` 前置检查（`pendingReleaseVersion`）或 `bump.config.ts` 发布钩子（`assertReleaseNotesForRelease`）机械执行；其余由起草者自查并请用户确认。

- `[自动]` 文件名为 `docs/releases/<V>.md` 与 `<V>.zh.md`，不带 `v` 前缀，英文无后缀、中文 `.zh.md`。
- `[自动]` 无 frontmatter、无 `#`/`##`/`####` 标题，首段导语非空，至少有一个非空 `###` 小节，空节已省略。
- `[自动]` 小节标题文字与 emoji 精确匹配且顺序符合 `upgrade` → `added` → `changed` → `fixed` → `internal` → `credits`。
- `[自动]` 每条普通条目匹配 `- **<scope>**:` 或 `- **<scope>**：`，scope 在 `SCOPE_ALLOWED_SECTIONS` 词表内且允许出现在当前小节（`dsh` 只在 `upgrade`，内部 scope 只在 `internal`）。
- `[自动]` 全文不含 `待确认`、`TODO`、`TBD`。
- `[自动]` 两份文件非空小节集合与顺序一致、各节条目数相同、对应位置 scope 相同；Credits 行数一致。
- `[自动]` 发布时两份文件均已 git 跟踪且相对 `HEAD` 无改动；`docs/releases/` 中 `> package.json.version` 的草稿恰好只有 `V` 一个。
- `[人工]` 导语 2–4 句，点出最重要的 1–2 项变化，并明确写了一次是否需要先升级 DSH。
- `[人工]` 破坏性变更和手动迁移步骤都在「升级与迁移」，基线变化合并成一条讲清新旧值，不与其他节重复；纯接口适配不需要用户手动操作时说明影响即可。
- `[人工]` 「修复」只写终端用户可感知的问题修复；所有维护者向变更（含 `playground`、`native`、`release`、`deps` 等）都归入「内部」且去掉「（维护者）」后缀，残留「维护者」字样已清理。
- `[人工]` 每条原因有上游做法、平台限制、ADR 或用户确认依据；链接为相对链接、目标与锚点在仓库及对应 tag 中真实存在，正文无 HTML 标签。
- `[人工]` 鸣谢只含排除规则之外的真人，格式 `- @<login> (#<PR>)`，缺账号时先问用户再定稿。

### 英文写作风格

- 用主动语态，写出动作执行者（`Adds ...`、`Removes ...`、`Fixes ...`、`Raises ...`）。
- 用短句，每句不超过 25 词，一句只表达一个意思。
- 条目正文统一用第三人称单数动词开头（`Adds ...`、`Removes ...`、`Moves ...`、`Fixes ...`），同一份文档内不混用祈使句和陈述句。
- 保留真实符号名、配置键、命令和文件名，用反引号包住。
- 不用破折号串联分句，用句号或逗号拆开；不用 HTML 标签。
