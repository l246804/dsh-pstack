# 场景

场景文件位于 [scenarios/](../scenarios/)，每个文件默认导出符合 `dsh-web-profile-playground` 约定的场景。配置按文件匹配规则发现场景，场景结果写入 `results/<id>/`。

## 目标

场景目标为 `native`、`native-render`、`adapted` 和 `adapted-render`。render 目标额外安装渲染对照依赖，用于富媒体与 GenUI 对照。`preview` 与 `ui` 只用于手动检查，不作为场景 target。

## 数据形状

场景声明标识、自然语言操作步骤、判据、适用目标和可选的 seed。步骤写给验证 agent 的操作顺序和截图时点；判据说明合格条件、反例和证据要求；目标限制适用的 target。已有场景见 `scenarios/`，具体字段约束以 `dsh-web-profile-playground` 的类型和文档为准，不在本文件重复列举。

## 编写规则

- 一个场景验证一个可观察行为。步骤写前置条件、用户任务和观察时点，判据写结果和证据，不把判定逻辑交给被测会话。
- 场景文件只使用框架支持的场景定义与 seed；配置元数据和 seed 辅助放在 `playground.config.ts` 或 `playground/` 根模块。
- 场景标识保持稳定并只使用小写字母、数字和短横线；名称变化时同步结果目录和索引。
- 改动场景后运行 `vp run playground:typecheck`，再用 `pnpm exec dsh-wpp list --config playground/playground.config.ts --json` 确认场景能被发现。
