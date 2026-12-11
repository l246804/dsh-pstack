# 项目架构

`dsh-pstack` 是 DeepSeek Harness 的 Cordis bundle。`native/` 生成上游基准，`playground/` 用真实会话确认缺口，用户审批处理建议，`src/` 实现适配。构建时换入产品适配答案，按需验证 adapted，并同步根 README 的要求、技能、能力与限制。agent 准备至 release-ready，由用户发布。

## Bundle assembly

根 `cordis.patch.yml` 选择 Host/Client 模块、注册技能并组合 preset。增删或改变模块、工具、服务、技能目录或 preset 时，同步装配、实现、导出和测试。各模块经 Cordis `inject` 使用 DSH 的工具、技能、LLM 和子代理服务，只声明实际需要的依赖。

## 模块与入口

| 模块 | 入口与边界 |
| --- | --- |
| Host | `src/index.ts` 先迁移用户目录，再注册唯一 Host face。角色、开关与旧日志维护各自定义 Remote 描述符，`src/shared/remote.ts` 聚合契约，协议模块独立于 Host 实现。 |
| 发现 | `src/models.ts`、`src/role-catalog.ts` 分别从实时 DSH 服务和角色配置提供只读目录。目录查询在 `src/models/discovery.ts`，由工具入口和角色服务共同调用；共享模型结构在 `src/models/catalogue.ts`。 |
| 角色 | `src/roles/role-manifest.ts` 驱动角色目录、文件解析、设置页和 `pstack_roles`。修改角色时核对上游来源和测试。角色、路由、预算规划与文件编辑分离。 |
| 存储 | `src/pstack/home.ts` 定义路径。`src/compat/` 在服务初始化时迁移旧位置和格式，`role-values.ts` 归一化仍支持的旧值。日常只读当前文件。`src/pstack/settings.ts` 管理全局默认设置，`config-lock.ts` 为设置、角色编辑和启动迁移提供同一套文件锁。 |
| 会话设置与工作流 | `src/poteto-toggle.ts` 负责 Remote、生命周期装配、Poteto 提示和工具限制；`src/poteto/checkpoint-lifecycle.ts` 管理检查点配置、提醒上下文、事件及待完成的 sidecar 写入。`src/pstack/subagent-model-restriction.ts` 独立管理会话模型限制，`agent-team-settings.ts` 通过宿主配置编辑器访问 Agent Teams 默认值。Poteto 开关、子代理模型限制和检查点配置的默认值存于 `$DSH_HOME/pstack/settings.json`。这些会话设置和提醒进度按会话写入 DSH `storageDomain` 的 sidecar。支持 Poteto 的主会话缺少检查点配置时，加载时尝试补存当前默认值。写入失败时使用默认值，下次读取检查点配置时重试。 |
| 旧日志 | 开关服务打开 sidecar 后挂载 `src/poteto/maintenance-service.ts`，等待修复再注册投影。该子服务及 `maintenance.ts` 负责维护 Remote、修复队列和日志转换，随开关服务卸载。 |
| Preset | `src/preset.ts` 注册装配组合，`src/readonly.ts` 使用宿主只读策略。文案在 `src/client/locales/` 或 `src/presets/preset-copy.ts`。 |
| Client | `src/client/index.ts` 通过 `plugins.detail.actions` 打开配置对话框，通过 `conversation.input.left` 提供手动技能选择器。`pages/`、`roles/` 管理配置交互和草稿，`skills/` 维护已复核的手动技能目录与插入逻辑，`components/` 组合宿主 primitives。技能命令经宿主 `InputActions` 写入草稿，角色及工作流数据走 Remote，关联插件管理使用可选宿主接口。 |

### 角色配置与委派

配置页 → Client 页面 API → `src/roles/role-remote.ts` → `src/role-service.ts` → `role-editor.ts` → `role-store.ts` → `$DSH_HOME/pstack/models.json`。`role-wire.ts` 定义传输类型。Client 挂载共享描述符，通过协议访问文件和 Host LLM 能力。

单行保存只查询请求中的提供方和模型，并保留其他未退役角色的原始配置值。`saveMany` 在请求内共用一次查询，逐行取得文件锁、读取最新文件、写入并返回各行结果。推理预算只调整已配置路由时跳过空角色。已知角色的路由无法解析时，预算保存返回错误。

`settings.json` 和 `models.json` 各自在 `$DSH_HOME/pstack/` 全局只有一份，所有 profile 共用。设置读取和会话首次取默认值直接读取当前文件，不保留 profile 内缓存；已保存的会话设置继续使用 sidecar 中的快照。支持 Poteto 的主会话在创建或恢复时缺少开关记录，会尝试补存当前默认值。服务初始化时已存在的会话只补检查点配置并核对工具限制；所有尚未保存开关记录的会话继续使用当前默认值，并在下一步执行前重新核对工具限制。

设置文件缺失或 JSON 损坏时使用默认值；其他 I/O 错误继续抛出，启动时也会检查。需要读取全局默认值的调用会报告读取失败，已有 mode 和 checkpoint 快照的会话在提示组装和 pre-step 中直接使用快照。

设置更新、角色单行/批量保存、预算更新及启动迁移按目标文件使用同一套 SQLite 写锁（`<文件>.lock`，等待上限 2 秒）。锁覆盖同步的读取、修改和原子替换，异步模型查询在取锁前完成。锁随作用域退出或进程结束释放；JSON 仍是配置存储，锁文件不保存配置。

调用方按需读取角色配置并选路。`src/subagent.ts` 校验参数，显式指定 `provider`、`model` 时经 DSH LLM 预检，将路由及可选 `reasoning_effort` 转为 `agentOptions` 后调用 `ctx.subagents.startActivation`。省略路由时继承父级，缺少文件或角色也能委派。每次调用启动一个子代理，同一消息可并行调用多次。中断使用官方服务。

Poteto 工作流开启时，会话设置服务用 `ToolsService.restrict` 隐藏原生 `subagent`、`subagent_fork` 和 `list_subagent_models`，关闭时恢复。委派模型限制是独立的会话设置。创建会话时将全局默认值存入 sidecar，升级前没有记录的会话按关闭处理。模型限制开启时，`pstack_subagent` 在 DSH 预检前读取与 `pstack_roles` 共用的角色配置，显式模型须匹配任一角色中的提供方和模型。两处读取都会告警并忽略未知角色键。已知角色配置有误时返回错误。

### 官方类型与依赖

用 `import type` 直接引用对应 `@deepseek-ai/*` 包的完整契约。跨包 Remote 类型来自 `@deepseek-ai/dsh-api-remotes/client`。本地类型限于角色文件、委派结果、页面草稿等自有结构，以及官方声明缺失的服务切片。避免多余的 `Pick`、别名及静态类型已保证的检查。

运行时内部模块依赖定义功能的模块，不反向导入 `src/` 根部的插件入口。Client 和共享 Remote 的运行时依赖图不得引入 Node 内建模块，产品源码不得依赖仓库脚本、生成器、playground 或测试。`tests/architecture.test.ts` 从自身位置定位源码目录并确认扫描结果非空，通过语法解析检查静态导入、再导出及字面量动态导入，并沿 Client/Remote 的本地依赖追踪传递依赖；类型导入不会被误判为浏览器运行时依赖。

依赖按运行时所有者声明。宿主提供的服务放 `peerDependencies`，随插件提供的运行时库放 `dependencies`，两者使用 `runtime` catalog。纯类型用 `devDependencies` 和 `types` catalog。React 由宿主加载，只列开发依赖。Host/Client 构建均外部化 `@deepseek-ai/*` 和 React。`dsh.client.inject` 只声明需要加载的 assembly。`cordis.patch.yml` 引用的随 DSH 发布的插件包从宿主安装解析，不在本包 `package.json` 声明。[依赖归属决定](./adr/0003-declare-dependencies-by-runtime-owner.md)

## 生成与发布

1. `native/scripts/fetch-upstream.ts` 按 `native/upstream.lock.json` 恢复已发布上游，或更新到上游最近一次升版提交。缺少 lock 时按最新升版建立钉定。`generate-pstack.ts` 从 `native/upstream/` 和 `native/dsh.md` 生成唯一的 `native/pstack/`。CLI 处理 I/O，`native/scripts/lib/` 负责纯转换。基准能力、依据及缺口分别见 `native/dsh.md`、`dsh-evidence.md`、`gaps.json`。[基准维护](../native/AGENTS.md)
2. 移植上游技能时先在 playground 审核，再改生成器或手写来源。用 `vp run native:generate` 更新生成树并提交产物。`vp run build` 构建 Host/Client，直接使用工作树中的 `native/pstack/`，将生成树、`src/dsh.md` 和 `src/pstack-overrides/pstack/` 中的替换文件装配到 `dist/pstack/`。替换文件沿用上游相对路径，`vp run overrides:check` 检查对应的上游文件是否变动。变更原因和复核流程见[替换记录](../src/pstack-overrides/OVERRIDES.md)。`src/lib/paths.ts` 定位发布资源。Client 入口通过 `?inline` 导入样式，客户端注册代码通过 `meta().stylesheets` 将其交给 DSH 渲染器按依赖顺序安装。
3. 构建按原样将 `skills/.agents/skills/`、`skills/authored/` 复制至 `dist/skills/vendored/`、`dist/skills/authored/`，补丁通过 `bundledSkillDir` 定位。[技能来源与同步](../skills/AGENTS.md)

## 发布元数据

`scripts/release-metadata.ts` 读取 `package.json`、`native/upstream.lock.json`。`scripts/lib/readme-badges.ts` 按传入值渲染、替换和校验徽标，`scripts/lib/compatibility.ts` 处理发布行、分组和归档。

- 日常运行 `vpx scripts/release-metadata.ts` 只同步各语言 README 徽标。DSH 显示当前 `engines.dsh` 完整范围，pstack 显示兼容表最新发布行打包的版本，允许上游 pin 先行。
- `vp run metadata:check`（`--check`）只读核对徽标与兼容表。当前范围尚无发布组时标为待发布，仍检查两个徽标。
- 各语言 README 的兼容表和 `docs/compatibility-history*.md` 由发布钩子维护。日常维护、文档审查和基线升级均不得手动修改已发布记录，也不得调用 `syncReleaseMetadata` 补写待发布行。bumpp 创建发布提交时，`bump.config.ts` 在升版后调用该函数更新兼容表、历史归档和徽标，并将改写纳入该提交。`scripts/release.sh` 使用已确认的根 `RELEASE.md`。[发布说明指南](./release-notes.md)

## Playground runner

`playground/scripts/` 校验 confirmed 缺口与场景契约，和 `playground/runner/` 共用场景定义。runner 内部按以下边界调用。

| 目录 | 职责 |
| --- | --- |
| `cli/`、`execution/` | CLI 解析参数、输出和设置退出码。执行层接收参数、返回结果，负责批次调度、单场景运行、等待及取消。 |
| `worker/`、`container/` | worker 准备 profile、插件、fixture、路径与进度。容器层检查镜像、定义挂载、管理生命周期。 |
| `browser/`、`storage/` | 浏览器层集中 agent-browser、页面选择器、就绪判断及截图。存储层是唯一的 DSH 会话日志适配点：按文件名发现日志、与压缩格式无关地读取，并通过 Host 的 Markdown 导出路由提供 transcript；写入 DSH 工作区存储前校验其 unit 版本。执行流程经此读取，状态查询独立于执行器。 |
| `evidence/` | 只提取执行事实（会话入口、预设、模型路由、回合结束），执行文件与回合类机械断言，读写本地记录、导出图片。技能加载、工具报错和回复内容由分析者读 transcript 判断。 |
| `config/` | 状态、截图收集、停止只读 runtime 配置，浏览器验证另读 browser 配置。凭据和模型预检按需加载，`config.example.ts` 用 getter 延迟发现 provider。 |
| `scenario/`、`shared/` | 场景注册、步骤模型与适用范围、共享路径与 CLI 参数校验。 |

仓库自有 TypeScript 命令统一通过 `scripts/lib/cli.ts` 声明并解析选项，兼容 Vite+ 转发的 `--`，拒绝未知选项与位置参数。

agent 手动检查客户端交互时自行管理浏览器，复用独立的 adapted/ui worker。[UI 验证](../playground/docs/ui.md)

## 验证分层

手动技能选择器的 `src/client/skills/catalogue.ts` 保存已核对的随包技能名称、描述和分组。列表展示 `src/client/locales/skills.ts` 中的本地化用途，浮层展示完整描述或译文。`scripts/lib/manual-skills.ts` 从生成树与替换文件合并后的技能提取元数据和引用证据，结合 `scripts/manual-skills.review.json` 中已复核的工作流来源、间接引用与排除理由，检查每项技能都有唯一去向。`vp run skills:audit` 输出清单。`vp run skills:check` 和漂移测试检查归类是否完整、手动技能描述是否一致，以及手动入口是否允许用户调用。[手动技能目录维护](./manual-skills.md)

`vp run ci` 的自动检查以 [package.json](../package.json) 的 `ci` 脚本和 [vite.config.ts](../vite.config.ts) 的任务定义为准。测试归所属目录，仓库发布测试在根 `tests/`。`native/tests/` 查钉定、生成转换、缺口枚举；`playground/tests/` 查场景契约与集成，`playground:gap-lock` 核对 confirmed 缺口覆盖与描述指纹。真实 Cordis、profile、模型验证按需在 playground 运行，原始证据留在 worker，结论及选用截图入 `playground/results/`。当前协议和行为以官方类型、`src/` 实现及契约测试为准。[验证场指引](../playground/AGENTS.md)
