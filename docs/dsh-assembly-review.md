# DSH 装配核查

核查运行时为 `0.4.1-alpha.1`。版本下限见 `package.json`，编译依赖见 `pnpm-workspace.yaml`。本页记录当前装配结论。能力替换证据见 [native/dsh-evidence.md](../native/dsh-evidence.md)。

## 支持要求

- Client 使用 `dsh-client-ui-primitives/client` 与 `dsh-client-ui-slots/client` 的正式入口，按宿主 React 19 类型编译。
- Poteto 限制直接向 `ToolsService.restrict` 提交 `subagent`、`subagent_fork` 及其模型发现工具 `list_subagent_models`。工具注册前声明限制，限制覆盖原生工具和 PTC 的程序绑定；PTC 顶层工具目录只有 `run_code`，程序绑定是否存在要单独核对。
- 四个 pstack 工具声明 `host: "independent"`，按宿主服务管理模型、角色和子代理。未声明 `host` 的工具按仅本地处理，调用目标为其他主机时以 `HOST_UNSUPPORTED` 失败。执行主机允许列表由宿主 `execHostPolicy` 按会话管理，本仓工具不读取或改写该列表。
- `engines.dsh` 声明 `>=0.4.0-alpha.1`，当前核查运行时为 `0.4.1-alpha.1`。Client 注入 `remote:<namespace>` 关联服务键。包版本与已发布兼容表由发布流程维护。

## 根补丁逐行结论

根补丁 35 行的插件入口均可解析。配置通过对应插件导出的 `Config` 或本仓配置解析器核查，无配置行按默认装配检查；三组技能目录由实际安装后的插件加载验证。同结论的行按 `preset-*` 归组，`preset-*` 指 `preset-poteto-agent`、`preset-comment-sicko`、`preset-readonly` 三条同名子行。表中省略官方包的 `@deepseek-ai/` 前缀，含 `!!js` 的表达式在 schema 检查中仅作为字符串处理。

补丁行引用的 `@deepseek-ai/dsh-persona`、`@deepseek-ai/dsh-skill-filesystem` 和 `@deepseek-ai/dsh-tool-*` 由 DSH 宿主提供。新增或替换行时按宿主包清单核对包名与入口。`pnpm peers check` 检查工作区依赖图中的 peer 缺失和版本不匹配。

| 行 id | 插件 | 当前结论 |
| --- | --- | --- |
| `pstack` | `dsh-pstack` | 根 Remote 和用户目录服务正常挂载。 |
| `pstack-skills`、`pstack-vendored-skills`、`pstack-authored-skills` | `dsh-skill-filesystem` | 三个独立 provider 与其 `dist/pstack/skills`、`dist/skills/vendored`、`dist/skills/authored` 目录有效；各自 `providerName`、默认根禁用、监听禁用成立。 |
| `pstack-models` | `dsh-pstack/models` | `llm`、`tools` 注入与工具注册契约有效。 |
| `pstack-role-service` | `dsh-pstack/role-service` | `llm`、`typert`、`pstackHome` 注入有效；真实 UI 可读取角色。 |
| `pstack-release-notes` | `dsh-pstack/release-notes-service` | `typert`、`pstackHome` 注入有效；无配置字段；提供 `pstackReleaseNotes` Remote 供升级弹窗与发布说明标签页调用。 |
| `pstack-role-catalog` | `dsh-pstack/role-catalog` | 角色工具注册和模型目录契约有效。 |
| `pstack-subagent` | `dsh-pstack/subagent` | `provider: spawn`、`maxDepth: 2`、装载期深度能力检查与 `systemPrompt` 深度提示均与官方委派服务契约一致。 |
| `pstack-poteto-toggle` | `dsh-pstack/poteto-toggle` | 提示、投影、sidecar 服务有效；限制覆盖 native/PTC，支持延迟注册和插件重载。 |
| `preset-poteto-agent`、`preset-comment-sicko`、`preset-readonly` | `dsh-pstack/preset` | 三个 preset 的 id、排序、文案和子插件组合有效。 |
| `preset-*/persona` | `dsh-persona` | 实现、评论审阅和只读研究三段 `prefix` 均接入系统提示。 |
| `preset-*/tool-bash` | `dsh-tool-bash` | 非 Windows 分支与 shell 服务组合有效；readonly 的写入限制由只读策略承担。 |
| `preset-*/tool-pwsh` | `dsh-tool-pwsh` | Windows 分支入口和配置有效；未做 Windows 运行验证。 |
| `preset-*/tool-fs` | `dsh-tool-fs` | poteto-agent 默认可编辑，`applyPatch` 随 `edit` 默认启用；另两个以 `write: false`、`edit: false` 同时阻止 `apply_patch` 注册。 |
| `preset-*/tool-fs-search` | `dsh-tool-fs-search` | `sampleOverCapGlobResults: false` 有效，工具名为 `glob`、`grep`。 |
| `preset-poteto-agent/tool-todo` | `dsh-tool-todo` | `allowParallelInProgress: true` 有效。 |
| `preset-poteto-agent/tool-jobs` | `dsh-tool-jobs` | `jobs`、提示和工具服务依赖由宿主提供。 |
| `preset-poteto-agent/tool-web` | `dsh-tool-web` | `fetch: true`、`searchTimeoutMs: 60000` 有效。 |
| `preset-*/pstack-subagent` | `dsh-pstack/subagent` | 委派配置与根工具一致；poteto-agent 保留本插件的路由权限边界。 |
| `preset-readonly/readonly-policy` | `dsh-pstack/readonly` | `SandboxPolicyScope` 接口及只读策略测试通过。 |

宿主 base/preset 组合提供 `tools`、`fs`、`shell`、`shellEnv`、`subprocess`、`workingDirectory`、`systemPrompt`、`jobs`、`web`、`agents`、`subagents` 等依赖。官方 Web 装配将 slots/primitives/dockkit 作为 immediate 插件在 renderer 前加载；本包 `dsh.client.inject: []` 与 Client 的 `remote`、`slots`、`locale` 依赖成立。依赖包归属规则不改变官方包解析，随包依赖不是插件行。

按 `0.4.1-alpha.1` 的包 `Config` 复核，上表官方配置字段均存在；`dsh-tool-fs` 的 `applyPatch` 默认跟随 `edit`，`write: false`、`edit: false` 同时阻止 `apply_patch`，`dsh-tool-fs-search` 与 `dsh-tool-todo` 的必填字段一致。官方 `dsh-tool-subagent` 的 `Config` 使用 `maxDepth` 并拒绝 `persona`、`toolFilter`；本仓根补丁不挂载该工具，`pstack-subagent` 使用自有 `provider`、`maxDepth` 配置。

## 官方变更落点

评估来源为当前运行时随附的 `docs/upgrade-guide/README.md` 与已打包的工具和服务源码。

| 说明主题 | 本仓结论 |
| --- | --- |
| agent-preset-select | 本仓不调用 `agentPresets.recompose`；`src/preset.ts` 只调用 `register`，`src/poteto-toggle.ts` 读取 `presetForSession`，`src/poteto/projection.ts` 消费 `agent-preset/selected`。类型检查通过。无影响。 |
| auto-review-response-review | 本仓与 Playground 不启用自动权限模式插件，不读取 `AUTO_REVIEW_*`、`AUTO_PRESET_UNAVAILABLE` 错误码或结果文本；官方 profile 自带两种权限预设。无影响。 |
| browser-binary-results | 本仓 Client 不读取二进制一元 Remote 结果，也不构造文档预览渲染器；`pstackReleaseNotes` 只返回文本与 JSON 字段。无影响。 |
| cordis-bail-result、cordis-fiber-error、cordis-fiber-liveness、cordis-fiber-signal | 本仓不导入 `isBailed` 或 `CordisError`，不访问 `fiber.uid`、`fiber.assertActive`、`runtime.fibers`、`fiber.signal` 或 `PluginFiber`；`ctx.on` 监听器均不返回 `false`，`exec.signal` 只在工具执行中检查中止。类型检查通过。无影响。 |
| cua-preset-tools | 本仓三个自定义 preset 不挂载 `@deepseek-ai/dsh-tool-cua`，不向模型提供电脑操作工具。官方内置 preset 自带该行；本仓按设计保持不挂载。 |
| deepseek-credential-sources | 本仓不调用 `ctx.deepseekAccount` 的凭证或通知方法，不导入相关类型，浏览器不读取 `account` 通知命名空间；Playground 的 `deepseek-account` 是 LLM 提供方路由名。无影响。 |
| file-creation-mode、new-text-file-permissions | 本仓产品代码与 Playground 不调用 `ctx.fs.writeText`/`writeBytes`，也不构造 `FileOperationRequest`；配置与会话文件写入走 `node:fs` 与 `src/lib/atomic-write.ts`。宿主 `write`、`apply_patch` 新建文本文件请求 0644，`ctx.fs.writeText`/`writeBytes` 要求调用方指定 `createMode`；本仓不依赖 0600 默认值。无影响。 |
| inbox-admitting-projection | 本仓 Client 挂载 `plugins.bundle.config`、`conversation.input.left`、`conversation.input.right`、`conversation.input.model.options`、`conversation.session.header.actions` 与 `shell.overlay` 六个槽位，不构造 `SessionSnapshot` 夹具，不读 `pendingSubmissions` 或 `PendingSubmissionPlacement`，没有自定义 `conversation.chat.flow` 渲染器。无影响。 |
| local-shell-providers | 本仓不导入 `dsh-bash-local`、`dsh-pwsh-local`，不调用 `assertServiceableBashConfig` 或 `assertServiceablePwshConfig`，也不管理它们的对等依赖；根补丁只引用宿主的 `dsh-tool-bash`、`dsh-tool-pwsh`。无影响。 |
| pi-ai-1-12-model-catalog | 本仓不内置模型 ID，仓库不引用 pi-ai 1.12.0 目录中的 22 个移除 ID；角色路由由用户配置，Playground 只透传用户给出的 `modelOverrides`，夹具只用 DeepSeek 路由。无代码改动。 |
| schedule-cleanup | 本仓不实现 Schedule source，不匹配 `SourceErrorCode` 或 `SOURCE_DISPOSAL_FAILED`；`dsh.md` 的 `/loop` 映射只提到 `schedule_create` 工具，工具行为一致。无影响。 |
| session-modes | 本仓不覆盖内置 preset，也不使用 `BuiltInPresetCopyKey`。`src/preset.ts` 注册自定义 preset，其 `Config` 支持官方 `dsh-agent-preset` 的 `availability` 字段（`legacy`、`hidden`）。Playground 使用官方默认预设配置，不覆盖 `agent-preset-registry`。`native/dsh-evidence.md` 与 `native/gaps.json` 的 preset 证据按当前运行时核对。 |
| sidebar-text-preview | 本仓不挂载文档预览插件，也不按 ID 选择纯文本渲染器；`native/gaps.json` 的视频不可预览证据引用 `dsh-client-ui-sidebar-documentpreview` 的不可预览扩展名列表，文件与结论有效。无影响。 |
| workspace-installation-directory | 本仓不实现 `IWorkspaces`，不调用 `workspaces.create`、`workspace/updateEnvironment`，也不注册编辑工作区对话框条目。无影响。 |

## 客户端实现复核

- React 与 React DOM 由宿主提供并外部化；源码未用 React 19 移除的 API、旧 context、字符串 ref 或 `defaultProps`，`useRef` 均有初始值，类型检查用 React 19。
- 按钮、开关、复选框、标签、状态、选项卡、Tooltip、Modal、Toast 复用官方 primitives；官方提供等价图标时复用 primitives，其余使用本地 SVG。角色与预算的选择控件由官方 `Menu` 与 `Button` 组合。
- 官方 `Modal` 维护关闭回调、键盘行为和焦点栈。预算、修复扫描与放弃确认对话框直接复用官方 `Modal`。
- 官方只导出 `Toast` 组件，通知入口通过 `createRoot` 渲染它；角色草稿、多路由和预算预览属于本插件业务。
- 响应式、主题和文档标准 hooks 由宿主 slot 提供；本仓未构造完整标准 props、私有主题源或媒体查询监听。

## 验证范围

- `vp run ci` 各步检查与 455 项测试通过。[自动检查范围](./architecture.md#验证分层)
- 包装工具的 schema、默认值、提示及返回契约由 `src/tests/dsh-tool-contract.test.ts` 对 `0.4.1-alpha.1` 核查，差异清单成立。
- 以 `0.4.1-alpha.1` 的类型、已装包与升级指南重扫四条 confirmed 缺口；证据符号与可达性复核后状态保持 confirmed，缺口映射不变。
- 核查使用发布包类型、`vp run ci`、工具契约测试与配置 schema，核对根补丁 35 行的官方插件 `Config`、适配证据符号、Playground 默认配置与客户端槽位；未重跑真实会话场景与 Web 界面，未验证 Windows 与 pwsh 分支。
