# 参与 dsh-pstack

dsh-pstack 把 pstack 工作流移植到 DeepSeek Harness。这份文件说明一个改动在维护者合并之前要满足什么。

## 动手之前

- 先读仓库根目录的 `AGENTS.md`，再读你要改的目录里的 `AGENTS.md`（如果有）；每个目录的规则写在该目录的文档里。
- 按[领域文档指引](./docs/agents/domain.md)查阅与改动相关的术语和决定。建议重新讨论已有决定时，引用记录并说明情况发生了什么变化。

## 环境

用 `vp install` 安装依赖。安装会同步开发用技能和随包技能。CI 在缺少上游钉定树时会恢复该树，因此新检出的仓库需要网络。

## 提交前自检

```sh
vp run ci
```

PR 检查用 `pnpm run ci` 运行同一 `ci` 脚本。推之前先跑一遍；本地用 `vp run ci` 运行同一脚本。提交时由 `vp install` 经 `prepare` 安装的 `.vite-hooks/commit-msg` 校验。提交标题须符合 Conventional Commits；Merge、Revert、fixup!、squash!、amend! 标题直接放行。

## 提交 PR

- 一个 PR 聚焦一个问题，并包含该改动所需的文档同步。
- 提交信息使用 Conventional Commits。破坏性变更使用 `type!:` 形式，例如 `feat!: ...`。
- 文档有多个本地化版本。改一份文档时，在同一次 PR 里把每个本地化版本都改掉。
- 发布说明由 agent 会话按[发布说明指南](./docs/release-notes.md)编写；发布、版本号和标签只由维护者处理。
- PR 正文按 [AGENTS.md](./AGENTS.md#pull-requests) 的要求撰写。

## 评审

PR 的检查通过后由维护者合并。评审时可能需要说明为什么选了这个设计；领域文档指引说明了何时值得把取舍写成 ADR。

## 授权

项目不要求签署 CLA。提交的贡献采用 [MIT 许可证](./LICENSE)。

随包发布的 pstack 和第三方技能沿用各自的上游许可证。第三方技能的版权声明见 [NOTICE](./NOTICE)。从上游项目复制文字或代码前，请先查阅相应的许可证。
