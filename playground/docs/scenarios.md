# 场景

场景文件位于 `scenarios/<id>.ts`，默认导出一份 `BehaviorScenario`，文件名与 `id` 一致；注册表自动发现该目录的 TypeScript 文件，结果放在 `results/<id>/`。准备和运行按 [run.md](./run.md)，结果判定按 [judge.md](./judge.md)。

## 来源与对应关系

- gap 场景来自 `native/gaps.json` 中 `confirmed` 的缺口，声明 `kind: "gap"` 和对应的 `gap` id，`capability` 等于该 id。每个 confirmed 缺口至少有一个场景，且场景覆盖 native；adapted 是否适用由 `variants` 声明。
- regression 场景验证已知行为，声明 `kind: "regression"`，不写 `gap`，不参与缺口覆盖和 gap-lock，也无需先新增缺口。

两类场景共用环境准备流程。缺口被推翻或排除后，删除对应 gap 场景，或在仍需防回归时改成 regression；缺口提取与审批遵循 [native 指引](../../native/AGENTS.md)。

`scenarios/gap-lock.json` 保存 confirmed 缺口 id 与描述的指纹，用于提醒复核场景，不记录运行结果或版本。新增或修改缺口后先检查对应场景，确认匹配后更新并校验：

```sh
vp run playground:gap-lock -- --write
vp run playground:gap-lock -- --check
```

`--write` 先检查覆盖关系再更新 lock，`--check` 只检查不写。覆盖关系、缺口身份与 gap-lock 由上述命令和 `playground/tests/playground-contracts.test.ts` 检查。描述改措辞也会触发复核；确认场景仍适用时只更新 lock，是否重跑按行为或判据变化决定。

## 编写

- 一个场景验证一个可观察行为。`steps` 写必要的前置条件、用户任务和观察时点，是给验证 agent 的自然语言步骤；`rubric` 写合格条件、反例和证据要求，判据留在场景定义里，不交给被测会话。可以只操作界面，也可以跨会话、重开、压缩或切换设置。
- 验证 agent 充当界面上的用户。被测会话可能弹出提问卡片；需要特定选项或回答时写进 `steps`，未指定时按 [run.md](./run.md) 的默认策略处理，并把问答记入证据。
- 初值在启动前准备：宿主模型、预设、权限和场景的 `agentTeamsDefault` 走 worker 的 Cordis patch；`settings` 写入插件的 settings.json，覆盖变体的 Poteto 默认值（adapted 开、native 关）；角色路由取自本地 `roleModels`。仅当操作本身是验证目标或没有配置入口时才在页面调整。
- 会话默认 `sandbox: "workspace-write"`。任务确需写工作区外的文件时，在对应场景显式声明 `sandbox: "danger-full-access"`，见 [设置技能场景](../scenarios/setup-pstack-write.ts)。它放开该会话对容器内可写文件的修改限制，不增加 Docker 挂载或权限。验证路径选择时，不向会话提供目标路径，也不用额外可写目录提示答案。
- `workspace.files` 放内联文本，`workspace.assets` 的键是目标相对路径，值默认是仓库相对来源。指定 `root: "home"` 可部署到该场景的容器 home，见 [旧规则场景](../scenarios/pstack-legacy-cursor-rule.ts)。只部署被测任务需要的资料，不能覆盖已有文件。
- `variants`、`environments` 声明适用范围，默认值见 `runner/scenario/defaults.ts`。未声明的组合不记失败；对照运行保持任务和判据相同。
- `id` 使用小写字母、数字和短横线并保持稳定，格式见 `runner/scenario/id.ts`，结构与字段见 `runner/types.ts`。

修改场景后运行 `vp run playground:typecheck` 和相关测试。用户调整场景集合时，同步删除或更新对应结果目录及索引；行为或判据变化时，在该项结果说明需要复核的具体原因，不把旧结果当作新判据的运行证明。
