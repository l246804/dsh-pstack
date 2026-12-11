# 运行

配置以 [config.example.ts](../config.example.ts) 和 `runner/types.ts` 为准。复制为本地 `playground/config.ts`，确认模型选择后执行 `vp run playground:doctor`；需要时用 `vp run playground:image` 构建与运行时匹配的镜像。`pstackSettings` 在 worker 启动前写进 `$DSH_HOME/pstack/settings.json`，用于让 worker 直接以非默认的开关或检查点设置运行，不必在界面上调整。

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

`collect` 默认只读当前批次，缺少本批记录时报错，不拿更早结果填充；显式传 `--scenarios` 时改为选择各场景最近的一条记录。它只把截图复制为 `results/<id>/<variant>-<environment>.png`，不写 JSON、不改 `result.md`、不清理未选中场景；阻塞记录没有截图时删除该组合旧图。

单独运行前，先按对应变体和环境执行 `prepare`。可以用 `bootstrap` 预检浏览器、模型和推理档位。运行后显式选择要收集的最近记录。

```sh
vp run playground:run -- --worker 0 --scenario <id> --variant native --environment base
vp run playground:collect -- --variant native --environment base --scenarios <id>
```

预检和场景执行会自行管理浏览器并保存整页截图。场景截图会先加高视口，让会话滚动区展开。

运行记录与 session 位置由命令输出，可从 worker 的 `evidence` 目录读取；重建 worker 前完成所需分析。截图收集不要求两侧记录的版本相同。

## 进度与停止

```sh
vp run playground:status -- --variant <variant> --environment <environment>
vp run playground:session-tail -- --variant <variant> --environment <environment> --worker <N> --scenario <id> --limit 10
vp run playground:stop-task -- --variant <variant> --environment <environment> --worker <N>
vp run playground:stop -- --variant <variant> --environment <environment>
```

长批次定期检查进度、transcript 末尾和 `latestAge`。`session-tail` 读取 Host 导出的 Markdown transcript，不解析会话日志结构。持续重复工具调用、长期无进展或偏离任务时执行 `stop-task`：写入停止请求并停止该 worker 容器，结束服务端模型调用与子进程。runner 异常或超时也会停止对应容器；批次不再给已停止的 worker 派发任务，有未运行场景时返回非零。重跑时用 `prepare --reuse` 重启已准备的 worker，沿用安装好的 profile 和插件，再执行 `bootstrap` 和所需场景。插件构建变化时用普通 `prepare` 安装新产物。结束后用 `stop` 停止剩余容器。

手动预览使用 `playground:open`、`playground:close`、`playground:reset`，对应 adapted/preview，不参与批次场景选择。用 `vp run playground:open -- --port 8989` 可指定预览端口。普通 `prepare` 和 `playground:open` 保留已有工作区与会话，并为 adapted 安装当前打包产物。已有工作区的 ID、名称、顺序、会话归属、置顶和归档状态会保留，缺少的场景工作区会补齐。`--reset` 和 `playground:reset` 清空对应 worker 的本地数据。

Agent 客户端交互验证使用独立的 `playground:ui:open`，见 [ui.md](./ui.md)。

## 修改后的检查

修改后运行 `vp run ci`（含根项目与 playground 类型检查）。场景集合、runner 和结果文档按各自改动验证；真实模型运行由用户按需触发。
