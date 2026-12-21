# src 目录说明

本文件只写 `src/` 的长期实现规范，不描述会频繁变化的模块清单、文件职责或实现步骤。模块图和入口以 [../docs/architecture.md](../docs/architecture.md) 为准。

## 适配交付物

- `dsh.md` 与 `dsh.zh.md` 维护随包适配答案，规则见 [../docs/dsh-adapter.md](../docs/dsh-adapter.md)。按上游路径替换发布资源时，同步[替换记录](./pstack-overrides/OVERRIDES.md)。
- `docs/extensions.md` 登记非缺口扩展，`docs/regressions.md` 登记跨移植回归，`docs/dsh-tool-adapters.md` 定义包装原生工具的契约与升级核查。

## 构建与依赖

依赖归属与版本 catalog 遵循 [ADR-0003](../docs/adr/0003-declare-dependencies-by-runtime-owner.md) 与 [ADR-0002](../docs/adr/0002-require-named-pnpm-catalogs.md)，以 `package.json` 与 `pnpm-workspace.yaml` 的实际声明为准。Client 入口通过 `?inline` 导入样式，并通过 `meta().stylesheets` 交给 DSH 渲染器按依赖顺序安装。

## 适配原则

优先复刻上游同一动作的调用形态，工具参数贴近运行时原生委派契约。上游 skill 的散文式决策留在调用方，不固化为配置结构、下标或专用参数；配置与映射由调用方读取或经只读发现获得，工具只做校验和执行。新增或改造工具前，对照上游同类动作确认没有引入新概念。

- 上游 `claude-code.md` 排除的 Cursor 云服务和平台能力同样舍弃；通用本地能力可独立适配，但不宣称等价。
- 非常用能力不默认补插件；环境不满足时报告不可用，不把跳过算作成功。
- 以当前运行时的能力和官方类型/API 为准；可选能力不默认存在，使用前先确认当前环境实际提供什么，并保留缺失时的降级。

## 边界

- Host、Client 和共享协议各守边界，跨边界只走明确契约。
- 生成物不手工修改，业务逻辑在 `src/` 内实现。
- 增删或改变工具、服务、skill 目录或 preset 时同步根 `cordis.patch.yml`，规则见[架构装配](../docs/architecture.md#bundle-assembly)。
- 新功能先确认是否来自 playground 缺口；非缺口扩展按 [docs/extensions.md](./docs/extensions.md) 登记。

## UI 风格

- 修改 UI 前核对官方 primitives 和公开 API；有等价能力直接复用，缺少时组合或薄适配，沿用默认外观和交互，对齐问题先查用法、尺寸和容器排版。见[复用宿主 UI 组件的决定](../docs/adr/0007-use-host-ui-primitives.md)。
- 本地 CSS 以必要布局为主；覆盖组件样式须有官方 API 无法满足的需求，限制作用范围并在代码旁说明原因。危险操作按后果使用官方危险态，缺少配置时用主题 token。
- 包装层保留必要的语义、交互或布局职责，重复结构复用已有组件或布局规则。
- 沿用现有图标、提示和本地化方式；精简布局时保留可访问性、焦点与键盘行为、禁用态、错误反馈和未保存草稿。

## 验证与记录

- 按仓库标准命令运行检查，具体命令以 `package.json` 和 `vite.config.ts` 为准。
- `src/tests` 验证插件自身的逻辑和行为，不复刻宿主 HTML 或组件；真实 Cordis、profile、浏览器或模型验证放 `playground/`。
- 修改布局或交互后按 [UI 验证说明](../playground/docs/ui.md) 在真实页面验证：视觉变化看截图，交互变化实际操作。
- 反复出现的移植陷阱登记到 [docs/regressions.md](./docs/regressions.md)，普通缺陷由测试和提交记录承载。
