# skills 目录

本目录维护随包发布的技能。用户用途与入口见根 README；目录来源、同步与发布关系如下。

| 来源 | 维护方式 | 发布位置 |
| --- | --- | --- |
| `authored/` | 本仓手写来源 | `dist/skills/authored/` |
| `.agents/skills/` | 按本目录 `package.json` 的来源和 ref 同步到本地，不提交（见本目录 `.gitignore`），`skills-lock.json` 记录实际提交和内容哈希 | `dist/skills/vendored/` |

## 修改与同步

- 第三方技能的同步副本（根 `.agents/skills/` 中被忽略的同步项与本目录 `.agents/skills/`）是本地生成物，已被 Git 忽略；不要手改，也不要提交，需要时重新运行 prepare 生成。
- 修改 authored 来源后，在仓库根运行 `vp run prepare` 复制到根开发安装位置。提交来源、根安装副本和根 `skills-lock.json`。
- 更新 vendored 时修改本目录 `package.json` 的来源/ref，在本目录运行 `vp run prepare`，只提交配置与本目录锁文件（第三方副本不入库）。根开发工具与发布技能分别钉定，不要求相同 ref。

## 用户文档

新增、删除、改名技能，或改变用途、来源后，核对根 README 各语言版本，更新受影响的清单、入口和署名；无需变更时报告“根 README 无差异”。
