# 场景

场景文件位于 [scenarios/](../scenarios/)，每个文件默认导出 `defineScenario({...})` 的结果。配置通过 `scenarios: ["./scenarios/*.ts"]` 发现文件，场景结果写入 `results/<id>/`。运行时是 `dsh-web-profile-playground@0.2.0`。

## 目标组合

场景目标使用 dsh-wpp target 表达原版组合：`native/base` 对应 `native`，`native/render` 对应 `native-render`，`adapted/base` 对应 `adapted`，`adapted/render` 对应 `adapted-render`。render target 额外安装 `@changfenhuang/dsh-genui@0.23.1`，用于原来的富媒体和 `render` GenUI 对照。`preview` 与 `ui` 只用于手动检查，不作为场景 target。

## 数据形状

```ts
import { defineScenario } from "dsh-web-profile-playground";

export default defineScenario({
  id: "example",
  steps: [{ text: "打开页面并记录可观察状态。", screenshot: "after" }],
  rubric: "说明通过条件、反例和证据要求。",
  targets: ["adapted"],
});
```

`steps` 是给验证 agent 的自然语言操作步骤。每项使用 `text`，需要截图时用 `screenshot: "before" | "after" | "both"`。`rubric` 说明合格条件、反例和证据要求。`targets` 限定目标；省略时适用于配置中的全部目标。

场景可以使用新包的 seed 字段：

- `profile.packages` 安装 `vendor/` 中的插件 tarball。
- `profile.patch` 注入必要的 profile patch 行。
- `workspace.files` 和 `workspace.assets` 准备工作区资料。
- `home`、`dshHome`、`profileHome` 准备对应目录的文件或资产。
- `env` 和 `mounts` 只在场景确实需要时声明。

源文件路径按 `playground.config.ts` 所在目录解析。每个场景只准备完成任务所需的资料，避免 seed 覆盖同一目标路径或环境变量。

## 编写规则

- 一个场景验证一个可观察行为。步骤写前置条件、用户任务和观察时点，判据写结果和证据，不把判定逻辑交给被测会话。
- 场景文件只使用新包 schema。配置元数据放在 `playground.config.ts` 或 `targets.ts`，不要把旧 runner 字段放回场景对象。
- 保持 `id` 稳定并使用小写字母、数字和短横线。场景名称变化时同步结果目录和索引。
- 改动场景后运行 `vp run playground:typecheck`，再用 `pnpm exec dsh-wpp list --config playground/playground.config.ts --json` 确认场景能被发现。