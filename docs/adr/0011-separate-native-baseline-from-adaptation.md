# 原生基准、真实会话验证和适配实现分别维护

`native/` 保存已发布上游和最小适配答案生成的基准树，`src/` 提供随包实现和适配答案，`playground/` 通过 `dsh-web-profile-playground` 在真实 DSH Web worker 中验证目标。每个 worker 的 profile seed 由 `playground/` 的目标配置和场景共同声明；加载插件的目标使用 `profile.packages` 安装仓库打出的 tarball。这样 native 对照不会因为加载插件而改变，适配结果也有独立的真实会话证据。

## 决策

- 以 `playground/playground.config.ts` 的 `defineConfig` 作为验证入口。
- 以 `defineScenario` 描述步骤、判据、目标和必要 seed，不在场景中复制 worker、容器或配置解析逻辑。
- 由 `dsh-wpp` 负责镜像、容器、状态、归档、home、workspace、profile 和 URL。仓库只保留配置、场景、插件打包脚本和结果。
- native 与 adapted 的结论分开记录；一个目标的通过结果不能替代另一个目标的证据。

## 结果

结果目录只保存场景结论、必要摘录和截图。原始 state、会话和日志留在 `.dsh-playground/`，按运行需要读取。
