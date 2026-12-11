# 场景

一个 `scenarios/<id>.ts` 默认导出一份 `BehaviorScenario`，文件名与 `id` 一致；注册表自动发现该目录的 TypeScript 文件，结果放在 `results/<id>/`。

## 来源与对应关系

- gap 场景来自 `native/gaps.json` 中 `confirmed` 的缺口，声明 `kind: "gap"` 和对应的 `gap` id，`capability` 等于该 id。每个 confirmed 缺口至少有一个场景，且场景覆盖 native；adapted 是否适用由 `variants` 声明。
- regression 场景验证已知行为，声明 `kind: "regression"`，不写 `gap`，不参与缺口覆盖和 gap-lock，也无需先新增缺口。

两类场景共用执行器。缺口被推翻或排除后，删除对应 gap 场景，或在仍需防回归时改成 regression；缺口提取与审批遵循 [native 指引](../../native/AGENTS.md)。

`scenarios/gap-lock.json` 保存 confirmed 缺口 id 与描述的指纹，用于提醒复核场景，不记录运行结果或版本。新增或修改缺口后先检查对应场景，确认匹配后更新并校验：

```sh
vp run playground:gap-lock -- --write
vp run playground:gap-lock -- --check
```

`--write` 先检查覆盖关系再更新 lock，`--check` 只检查不写。描述改措辞也会触发复核；确认场景仍适用时只更新 lock，是否重跑按行为或判据变化决定。

## 编写

- 一个场景验证一个用户可观察的行为。prompt 和 rubric 描述目标，不指定插件工具或 variant 的实现。
- `steps` 按顺序执行。`prompt` 在当前会话发一轮；`new-session` 在同一工作区新开一个会话，后续 `prompt` 落在新会话；`pstack-settings` 把 patch 合并进 worker 的 `$DSH_HOME/pstack/settings.json`，位于首个 `prompt` 之前的设置步骤在会话创建前生效，会话据此取到新的默认值。场景以 `prompt` 结尾，截图才落在最后一个回合上。
- 一个场景可以用多个会话：记录逐个保存每个会话的 id、文件、开场 prompt 和实际路由，`mechanicalFailures` 对每个会话分别核对入口、预设和模型路由。
- `workspace.files` 只放必要 fixture，内联内容只落进场景工作区。`workspace.assets` 从仓库复制文件：值写成字符串时落在工作区，写成 `{ source, root }` 时可用 `root: "home"` 放到 worker 主目录（例如 `.cursor/rules/pstack-models.mdc`）。主目录资产在下一个场景物化工作区时删除；与 worker 预置文件同名会被拒绝，避免场景覆盖 prepare 写入的状态。
- `assertions` 只检查文件与回合结束这类机械事实，需要排除旧值或误报短语时用 `artifact-not-contains`，`rubric` 定义最终合格条件。技能是否加载、工具是否报错、模型说了什么由分析者读导出的会话 transcript 判定，见 [judge.md](./judge.md)。纯视觉行为可只检查回合完成，再按 `uiObservations` 观察实际呈现；文字提到文件名不能证明播放器或图表存在。
- `variants`、`environments` 声明适用范围，默认值见 `runner/scenario/defaults.ts`。未声明的组合不记失败；对照运行保持任务和判据相同。
- `id` 使用小写字母、数字和短横线并保持稳定。结构与可用断言见 `runner/types.ts`。

修改场景后运行 `vp run playground:typecheck` 和相关测试。用户调整场景集合时，同步删除或更新对应结果目录及索引；行为或判据变化时，在该项结果说明需要复核的具体原因，不把旧结果当作新判据的运行证明。
