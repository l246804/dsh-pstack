# 运行

配置以 [config.example.ts](../config.example.ts) 和 `runner/types.ts` 为准。复制为本地 `playground/config.ts`，确认模型选择后执行 `vp run playground:doctor`；需要时用 `vp run playground:image` 构建与运行时匹配的镜像。

## 批次

按 `prepare → bootstrap → run-batch → collect` 串行执行。native 先生成基准树：

```sh
vp run native:generate
vp run playground:prepare -- --variant native --environment base --reset
vp run playground:bootstrap -- --variant native --environment base --all
vp run playground:run-batch -- --variant native --environment base --full
vp run playground:collect -- --variant native --environment base
```

adapted 先 `vp run build`，再按同样顺序把 variant 改成 `adapted`；`prepare` 安装当前打包产物。其他 environment 以 `runner/scenario/environments.ts` 和场景适用范围为准。

`--full` 运行该组合的全部适用场景，`--scenarios a,b` 只运行选中场景。批次结束后核对本地执行记录，再按 [judge.md](./judge.md) 分析并更新结果。执行或断言失败返回非零，记录齐全时仍可收集已有截图并分析原因。

`collect` 只读当前批次，缺少本批记录时报错，不拿更早结果填充。它只把截图复制为 `results/<id>/<variant>-<environment>.png`，不写 JSON、不改 `result.md`、不清理未选中场景；阻塞记录没有截图时删除该组合旧图。

单独运行场景后，显式选择要收集的最近记录：

```sh
vp run playground:run -- --worker 0 --scenario <id> --variant native --environment base
vp run playground:collect -- --variant native --environment base --scenarios <id>
```

运行记录与 session 位置由命令输出，可从 worker 的 `evidence` 目录读取；重建 worker 前完成所需分析。截图收集不要求两侧记录的版本相同。

## 进度与停止

```sh
vp run playground:status -- --variant <variant> --environment <environment>
vp run playground:session-tail -- --variant <variant> --environment <environment> --worker <N> --scenario <id> --limit 10
vp run playground:stop-task -- --variant <variant> --environment <environment> --worker <N>
vp run playground:stop -- --variant <variant> --environment <environment>
```

长批次定期检查进度、最后事件和 `latestAge`。持续重复工具调用、长期无进展或偏离任务时执行 `stop-task`：写入停止请求并停止该 worker 容器，结束服务端模型调用与子进程。runner 异常或超时也会停止对应容器；批次不再给已停止的 worker 派发任务，有未运行场景时返回非零。复用前重新 `prepare → bootstrap`，结束后用 `stop` 停止剩余容器。

手动预览使用 `playground:open`、`playground:close`、`playground:reset`，对应 adapted/preview，不参与批次场景选择。普通 `prepare`、`--reuse` 和 `playground:open` 复用容器内已有工作区，保留工作区 ID、名称、顺序、会话归属、置顶和归档状态，只补充缺少的场景工作区；`--reset` 和 `playground:reset` 清空对应 worker 的本地数据。

Agent 客户端交互验证使用独立的 `playground:ui:open`，见 [ui.md](./ui.md)。

## 对照旧 Cursor 角色配置

在独立的 adapted/preview worker 验证 [#87](https://github.com/l246804/dsh-pstack/issues/87)。用用户确认的两条可用路由，分别作为父会话和 `swarm workers` 的模型。在启动 worker 后，将 [旧 Cursor 规则 fixture](../scenarios/fixtures/pstack-models.mdc) 复制到该 worker 的 `home/.cursor/rules/pstack-models.mdc`。容器会从 `~/.cursor/rules/pstack-models.mdc` 看到它。

1. 用 `/setup-pstack` 为 `swarm workers` 保存一条与父会话不同的路由。检查 worker 的 `home/pstack/models.json` 中保存的路由、会话中的 `pstack_roles` 回读结果，以及旧 `.mdc` 的内容是否仍与 fixture 相同。
2. 开新会话，用 `/swarm` 让一个 worker 统计示例文件里的非空行。检查会话是否读取 DSH 适配说明、调用 `pstack_roles` 并让子代理实际用上保存的路由。用 `/poteto-help` 询问 `swarm workers` 当前配置，核对答复和角色查询结果。
3. 在角色设置里清除 `swarm workers` 的配置，将 worker 的 `.mdc` 中 `swarm workers` 改为显式模型 slug，再重复 `/swarm`。检查子代理继承父路由。用相同输入重复各组并记录通过次数和会话日志。

## 修改后的检查

修改后运行 `vp run ci`（含根项目与 playground 类型检查）。场景集合、runner 和结果文档按各自改动验证；真实模型运行由用户按需触发。
