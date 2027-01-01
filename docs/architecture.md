# 项目架构

`dsh-pstack` 是 DeepSeek Harness 的 Cordis bundle。`native/` 生成上游基准，`playground/` 用真实会话确认缺口，用户审批处理建议，`src/` 实现适配。构建时换入产品适配答案，按需验证 adapted，并同步根 README 的要求、技能、能力与限制。agent 准备至 release-ready，由用户发布。

## Bundle assembly

根 `cordis.patch.yml` 选择 Host/Client 模块、注册技能并组合 preset。增删或改变模块、工具、服务、技能目录或 preset 时，同步装配、实现、导出和测试。各模块经 Cordis `inject` 使用 DSH 的工具、技能、LLM 和子代理服务，只声明实际需要的依赖。

## 模块与入口

| 模块 | 入口与边界 |
| --- | --- |
| Host | `src/index.ts` 先迁移用户目录，再注册唯一 Host face。角色、开关与旧日志维护各自定义 Remote 描述符，`src/shared/remote.ts` 聚合契约，协议模块独立于 Host 实现。发布说明由 `src/release-notes-service.ts` 提供 `pstackReleaseNotes` Remote，启动时缓存运行版本 `activeVersion` 与 `package.json` 仓库地址，读取 `docs/releases/` 归档、改写相对链接并按 `settings.json`/`models.json` 是否存在区分全新安装、读写 `lastSeenReleaseVersion`；纯格式、提示策略与 wire 契约在 `src/release-notes/`。 |
| 发现 | `src/models.ts`、`src/role-catalog.ts` 分别从实时 DSH 服务和角色配置提供只读目录。目录查询在 `src/models/discovery.ts`，由工具入口和角色服务共同调用；共享模型结构在 `src/models/catalogue.ts`。 |
| 角色 | `src/roles/role-manifest.ts` 驱动角色目录、文件解析、设置页和 `pstack_roles`。修改角色时核对上游来源和测试。角色、路由、预算规划与文件编辑分离。 |
| 存储 | `src/pstack/home.ts` 定义路径。`src/compat/` 在服务初始化时迁移旧位置和格式，`role-values.ts` 归一化仍支持的旧值。日常只读当前文件。`src/pstack/settings.ts` 管理全局默认设置，`config-lock.ts` 为设置、角色编辑和启动迁移提供同一套文件锁。 |
| 会话设置与工作流 | `src/poteto-toggle.ts` 负责 Remote、生命周期装配、Poteto 提示和工具限制；`src/poteto/checkpoint-lifecycle.ts` 管理检查点配置、提醒上下文、事件及待完成的 sidecar 写入；`src/poteto/checkpoint-prompt.ts` 定义提醒文案的默认值与校验。`src/pstack/subagent-model-restriction.ts` 独立管理子代理模型限制，`agent-team-settings.ts` 通过宿主配置编辑器访问 Agent Teams 默认值。Poteto 开关、子代理模型限制、检查点配置和检查点提醒文案的默认值存于 `$DSH_HOME/pstack/settings.json`。这些会话设置和提醒进度按会话写入 DSH `storageDomain` 的 sidecar。支持 Poteto 的主会话缺少检查点配置时，加载时尝试补存当前默认值。写入失败时使用默认值，下次读取检查点配置时重试。 |
| 旧日志 | 开关服务打开 sidecar 后挂载 `src/poteto/maintenance-service.ts`，等待修复再注册投影。该子服务及 `maintenance.ts` 负责维护 Remote、修复队列和日志转换，随开关服务卸载。 |
| Preset | `src/preset.ts` 注册装配组合，`src/readonly.ts` 使用宿主只读策略。文案在 `src/client/locales/` 或 `src/presets/preset-copy.ts`。 |
| Client | `src/client/index.ts` 通过 `plugins.bundle.config`（key `dsh-pstack`）在插件详情页「设置」页签内联渲染配置页 `PstackConfigPage`，通过 `conversation.input.left` 提供手动技能选择器，通过 `conversation.input.right` 在模型选择器的推理等级前标识已开启的 Poteto 工作流。`pages/`、`roles/` 管理配置交互和草稿，`skills/` 维护已复核的手动技能目录与插入逻辑，`components/` 组合宿主 primitives。技能命令经宿主 `InputActions` 写入草稿，角色及工作流数据走 Remote，关联插件管理使用可选宿主接口。`src/client/release/` 提供 `shell.overlay` 升级发布说明弹窗与配置页「发布说明」标签页，经 `src/client/index.ts` 装配并通过 `pstackReleaseNotes` Remote 读取与确认。 |

### 角色配置与委派

配置页 → Client 页面 API → `src/roles/role-remote.ts` → `src/role-service.ts` → `role-editor.ts` → `role-store.ts` → `$DSH_HOME/pstack/models.json`。`role-wire.ts` 定义传输类型。Client 挂载共享描述符，通过协议访问文件和 Host LLM 能力。

单行保存只查询请求中的提供方和模型，并保留其他未退役角色的原始配置值。`saveMany` 在请求内共用一次查询，逐行取得文件锁、读取最新文件、写入并返回各行结果。推理预算只调整已配置路由时跳过空角色。已知角色的路由无法解析时，预算保存返回错误。

`settings.json` 和 `models.json` 各自在 `$DSH_HOME/pstack/` 全局只有一份，所有 profile 共用；边界见 [ADR-0013](./adr/0013-share-pstack-home-across-profiles.md)。设置读取和会话首次取默认值直接读取当前文件，不保留 profile 内缓存；已保存的会话设置继续使用 sidecar 中的快照。支持 Poteto 的主会话在创建或恢复时缺少开关记录，会尝试补存当前默认值。服务初始化时已存在的支持 Poteto 的会话只补检查点配置并核对工具限制；所有尚未保存开关记录的支持 Poteto 的会话继续使用当前默认值，并在下一步执行前重新核对工具限制。

设置文件缺失或 JSON 损坏时使用默认值；其他 I/O 错误继续抛出，启动时也会检查。需要读取全局默认值的调用会报告读取失败，已有 mode 和 checkpoint 快照的会话在提示组装和 pre-step 中直接使用快照；只有实际注入检查点提醒时才读取当前全局提醒文案。

设置更新、角色单行/批量保存、预算更新及启动迁移按目标文件使用同一套 SQLite 写锁（`<文件>.lock`，等待上限 2 秒）。锁覆盖同步的读取、修改和原子替换，异步模型查询在取锁前完成。锁随作用域退出或进程结束释放；JSON 仍是配置存储，锁文件不保存配置。

调用方按需读取角色配置并选路。`src/subagent.ts` 校验参数，显式指定 `provider`、`model` 时经 DSH LLM 预检，将路由及可选 `reasoning_effort` 转为 `agentOptions` 后调用 `ctx.subagents.startActivation`。省略路由时继承父级，缺少文件或角色也能委派。每次调用启动一个子代理，同一消息可并行调用多次。中断使用官方服务。Poteto 工作流开启时，会话设置服务用 `ToolsService.restrict` 隐藏原生 `subagent`、`subagent_fork` 和 `list_subagent_models`，关闭时恢复。子代理模型限制是独立的会话设置。创建会话时将全局默认值存入 sidecar，升级前没有记录的会话按关闭处理。子代理模型限制开启时，`pstack_subagent` 在 DSH 预检前读取与 `pstack_roles` 共用的角色配置，显式模型须匹配任一角色中的提供方和模型。两处读取都会告警并忽略未知角色键。已知角色配置有误时返回错误。设计与边界见 [ADR-0015](./adr/0015-let-the-plugin-authorize-delegation-routes.md) 和 [ADR-0019](./adr/0019-route-poteto-delegation-through-pstack.md)。

### 官方类型与依赖

用 `import type` 直接引用对应 `@deepseek-ai/*` 包的完整契约。宿主契约直接取自声明它的包（[ADR-0001](./adr/0001-use-official-contract-types.md)）。跨包 Remote 类型来自 `@deepseek-ai/dsh-api-remotes/client`。本地类型限于角色文件、委派结果、页面草稿等自有结构，以及官方声明缺失的服务切片。避免多余的 `Pick`、别名及静态类型已保证的检查。

运行时内部模块依赖定义功能的模块，不反向导入 `src/` 根部的插件入口。Client 和共享 Remote 的运行时依赖图不得引入 Node 内建模块，产品源码（不含 `src/tests/`，其本身不纳入扫描）不得依赖仓库脚本、生成器、playground 或测试。[tests/architecture.test.ts](../tests/architecture.test.ts) 检查相对导入的源码边界。依赖归属与版本 catalog 见 [src/AGENTS.md](../src/AGENTS.md)（[ADR-0003](./adr/0003-declare-dependencies-by-runtime-owner.md)、[ADR-0002](./adr/0002-require-named-pnpm-catalogs.md)）。

## 生成与发布

1. `vp run native:fetch` 按 `native/upstream.lock.json` 恢复已发布上游，或由 `vp run native:fetch:latest` 更新到上游最近一次升版提交。缺少 lock 时按最新升版建立钉定。`vp run native:generate` 从 `native/upstream/` 和 `native/dsh.md` 生成唯一的 `native/pstack/`。CLI 处理 I/O，`native/scripts/lib/` 负责纯转换。基准能力、依据及缺口分别见 `native/dsh.md`、`dsh-evidence.md`、`gaps.json`。[基准维护](../native/AGENTS.md)
2. 移植上游技能时先在 playground 审核，再改生成器或手写来源。用 `vp run native:generate` 更新生成树并提交产物。`vp run build` 构建 Host/Client，直接使用工作树中的 `native/pstack/`，将生成树、`src/dsh.md` 和 `src/pstack-overrides/pstack/` 中的替换文件装配到 `dist/pstack/`。替换文件沿用上游相对路径，`vp run overrides:check` 检查对应的上游文件是否变动。`src/lib/paths.ts` 定位发布资源。变更原因和复核流程见[替换记录](../src/pstack-overrides/OVERRIDES.md)。
3. 构建按原样将 `skills/.agents/skills/`、`skills/authored/` 复制至 `dist/skills/vendored/`、`dist/skills/authored/`，补丁通过 `bundledSkillDir` 定位。[技能来源与同步](../skills/AGENTS.md)

## 发布元数据

`scripts/release-metadata.ts` 读取 `package.json`、`native/upstream.lock.json`，由 `bump.config.ts` 在升版后调用。`scripts/lib/readme-badges.ts` 按传入值渲染、替换和校验徽标，`scripts/lib/compatibility.ts` 处理发布行、分组和归档。

- 日常运行 `vpx scripts/release-metadata.ts` 只同步各语言 README 徽标。DSH 显示当前 `engines.dsh` 完整范围，pstack 显示兼容表最新发布行打包的版本，允许上游 pin 先行。
- `vp run metadata:check` 只读核对徽标与兼容表。当前范围尚无发布组时标为待发布，仍检查两个徽标。
- 各语言 README 的兼容表和 `docs/compatibility-history*.md` 由发布钩子维护。兼容表按 DSH 范围分组，组内每个发布版本各占一行，新版本追加而不覆盖同系列旧行；根 README 只保留最新三个范围，更早的分组归档。日常维护、文档审查和基线升级不得手动修改已发布记录，也不得调用 `syncReleaseMetadata` 补写待发布行。发布说明在写作阶段定稿提交到 `docs/releases/<version>.md` 与 `docs/releases/<version>.zh.md`，`scripts/release.sh` 与 `bump.config.ts` 的 `execute` 钩子在升版提交前校验目标版本归档已提交且无未提交改动，并将兼容表、历史归档、徽标与目标版本归档纳入同一个 release commit 和 tag（bumpp 不改写归档正文），tag 后不再有删除归档的清理提交。`vp run release <version> -- --dry-run` 只做只读门禁与预演，不调用 bumpp 也不写文件。`scripts/release-notes.ts` 从 tag 中的归档组装 GitHub Release 双语正文。[发布说明指南](./release-notes.md) 与 [ADR-0022](./adr/0022-ship-release-notes-and-prompt-after-upgrade.md)

## Playground

`playground/` 只维护 `dsh-web-profile-playground@0.2.0` 的 TypeScript 配置、目标、场景、worker 包装脚本、插件 tarball 和验证结果。`dsh-wpp` 提供镜像、容器、worker 生命周期、状态文件、归档、workspace、home、profile 和访问 URL。验证 agent 按[场景步骤](../playground/docs/scenarios.md)操作真实页面，读取 `prepare` 返回的路径并记录结果；设计取舍见 [ADR-0021](./adr/0021-agent-led-playground.md)，入口见[验证场指引](../playground/AGENTS.md)。

| 文件或目录 | 职责 |
| --- | --- |
| `playground.config.ts` | 通过 `defineConfig` 声明目标表和场景匹配规则。 |
| `targets.ts` | 声明插件包、profile patch、workspace/home seed 和目标差异。 |
| `scenarios/` | 通过 `defineScenario` 声明 `id`、步骤、判据、目标和必要 seed。 |
| `scripts/pack-plugin.ts`、`scripts/fetch-genui.ts` | 构建根插件并校验 `@changfenhuang/dsh-genui@0.23.1`，将 tarball 放入 `vendor/`。 |
| `scripts/prepare.ts`、`scripts/manual.ts`、`scripts/stop.ts` | 以 TypeScript 包装场景准备、手动 preview/ui 的复用或重建，以及 worker 停止。 |
| `.dsh-playground/` | 保存 `dsh-wpp` 管理的 worker 状态、日志、home、DSH home 和 workspace。 |

仓库任务使用 `dsh-wpp` 管理 worker，并由 TypeScript 脚本保留原版命令：`playground:doctor`、`playground:image`、`playground:list`、`playground:prepare`、`playground:stop`、`playground:clean`、`playground:gap-lock`、`playground:open/reset/close` 和 `playground:ui:open/reset/close`。配置和场景的静态检查使用 `playground:typecheck`；真实会话证据按 [run.md](../playground/docs/run.md)、[ui.md](../playground/docs/ui.md) 和 [judge.md](../playground/docs/judge.md) 执行。

## 验证分层

手动技能选择器的 `src/client/skills/catalogue.ts` 保存已核对的随包技能名称、描述和分组。列表展示 `src/client/locales/skills.ts` 中的本地化用途，浮层展示完整描述或译文。`scripts/lib/manual-skills.ts` 从生成树与替换文件合并后的技能提取元数据和引用证据，结合 `scripts/manual-skills.review.json` 中人工复核的 `accepted`/`rejected` 菜单收录决定，检查这些决定覆盖全部随包技能并与 `src/client/skills/catalogue.ts` 的 `MANUAL_SKILLS` 一致。`vp run skills:audit` 输出清单。`vp run skills:check` 和漂移测试检查复核记录是否完整、手动技能描述是否一致，以及手动入口是否允许用户调用。[手动技能目录维护](./manual-skills.md)

`vp run ci` 的自动检查以 [package.json](../package.json) 的 `ci` 脚本和 [vite.config.ts](../vite.config.ts) 的任务定义为准。测试归所属目录（[ADR-0009](./adr/0009-keep-tests-with-the-owning-package.md)），仓库发布测试在根 `tests/`；Playground 配置和场景使用 `playground:typecheck`，worker 运行检查使用 `dsh-wpp doctor`、`list` 和按需的 `prepare`。真实 Cordis、profile、模型验证按需在 playground 运行，原始证据留在 `.dsh-playground/`，结论及选用截图入 `playground/results/`。[验证场指引](../playground/AGENTS.md)
