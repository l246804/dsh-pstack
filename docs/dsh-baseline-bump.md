# 升级 DSH 基线

运行时高于 `engines.dsh` 下限时，由执行升级的 agent 查目标运行时随附的升级指南。从下限逐站读到目标版本前一站，站名是被离开的版本。这些站随目标运行时一次安装齐备，跨几个版本也一次读完，不必安装中间版本。每条破坏性变更都核对 `src/`、根 `cordis.patch.yml`、适配答案覆盖的事实和包装工具的原生契约。

全区间均无影响时，报告结论即可，无需改文件、提交或另记已评估版本。命中或无法判断时走完整流程，无法核实的项注明原因。旧依赖上的 CI 只能验证旧编译基准。

## 完整顺序

1. **编译基准。** 更新涉及的 DSH catalog 条目和 lockfile，执行 `vp install`。包名和范围写法遵循同类官方包的 `package.json`。准入由 `engines.dsh` 单独决定，只有必须放弃旧版本才提高下限，同时更新各语言 README 要求行，运行 `vpx scripts/release-metadata.ts` 同步徽标。执行 `vp run ci`，解决针对目标包的失败后继续。[已发布兼容记录的维护边界](./architecture.md#发布元数据)
2. **装配。** 逐行核对根补丁的插件入口、行 id、config 字段及语义、preset 组合与子代理服务、工具名、技能目录和 `dsh.client.inject`。检查新增或退役的官方工具是否要声明或屏蔽。仅涉及可选插件的变更也写明当前组合是否受影响及原因。将每项结论写入[装配核查](./dsh-assembly-review.md)，随版本声明提交。
3. **适配答案与证据。** 逐项对运行时求证，更新 native 与 src 两套答案和译文。为每个替换项重新定位证据，用符号名定位。可用命令直接查询的版本事实归编译基准，需要核查运行时的映射归适配答案，两者可分别验证、提交。
4. **缺口与生成树。** 按 [native 指引](../native/AGENTS.md)重扫缺口，改判由用户决定。执行 `vp run native:generate`，产物与 `native/dsh.md` 同波提交。
5. **工具与场景。** 对照目标原生工具跑[包装契约测试](../src/docs/dsh-tool-adapters.md)，复核差异清单。适配答案或行为变化时，运行 `vp run playground:typecheck`、`pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json`，再按场景需要使用 `pnpm exec dsh-wpp prepare` 复核受影响行为。[验证场指引](../playground/AGENTS.md)
6. **交付。** 确认最低支持声明属实、装配逐项有结论，并通过 `vp run ci`。agent 停在 release-ready。迁移写入发布说明，用户发布时由钩子更新兼容记录与徽标。
