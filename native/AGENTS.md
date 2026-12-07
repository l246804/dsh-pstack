# native 基准

`upstream.lock.json` 记录已发布上游的版本、commit 和来源路径。`scripts/fetch-upstream.ts` 据此恢复未入库的 `upstream/`。`scripts/generate-pstack.ts` 按 `scripts/lib/generate.ts` 的规则注入映射指引和 `dsh.md`，生成 `pstack/`。两棵树均由脚本维护。

## 如何更新上游

1. 钉定点是目标版本的 bump commit，即把 `upstream/plugin.json` 的版本改成目标值的那个提交。`vp run native:fetch` 按 lock 恢复，无 lock 时取 main 当前版本。升级到 main 当前版本用 `vp run native:fetch:latest`，指定版本用 `vp run native:fetch -- --version <x.y.z>`，指定提交加 `--commit <sha>`。用本地 `--source` 更新钉定时，检出的 `origin` 须指向含该提交的 Git 远端，锁文件保存该远端地址。
2. `vp run native:generate` 重建生成树，按下文重扫 `gaps.json`。对照上游差异和产物，按[替换记录](../src/pstack-overrides/OVERRIDES.md)复核发布版覆盖的文件，同步受影响的 README、基线说明及译文。已发布兼容记录和 pstack 徽标遵守[发布元数据边界](../docs/architecture.md#发布元数据)。
3. `vp run native:generate:check` 通过，当前基线说明与产物一致后，同波提交 lock、生成树、缺口清单及必要文档，改动限于升级及其必要同步。

## 如何维护 dsh.md

逐项用 DSH 标准模式的事实填写 `dsh.md`，在 `dsh-evidence.md` 记录每项证据，经用户确认。按[适配答案规则](../docs/dsh-adapter.md)自检，并同步仅供审阅的 `dsh.zh.md`。运行 `vp run native:generate` 和 `vp run native:generate:check`。

## 如何提取缺口

1. **枚举。** 只依据 `pstack/`、`dsh.md`、`dsh-evidence.md` 和已安装 DSH 的公开文档、类型、可复查行为。逐一检查生成树 `skills/**`、`agents/**`、`docs/guide/**` 的全部 Markdown。
2. **判定。** 从上游要求确定必需的可观察结果，包括图像、图表、视频等交付形态。固定同一动作的调用单位、可选参数和产出，再查标准模式的内建工具、客户端呈现或 agent 自建手段能否保证它。已有适配答案和证据直接沿用，未覆盖的求证运行时。若另一动作仅产出相似结果，说明差别。以 native 实测仲裁，能通过则排除。`dsh.md` 已决定跳过的项不重开。
3. **登记。** 只把必需且未保证的行为写进 `gaps[]`，描述所需结果，从上游推导，避免从实现反推工具、配置或文件。每条含 `id`、`description`、`sources`、`evidence`、`status`，改判须有 `reason`。`files[]` 列本包相对 `path` 与 `gaps` 数组，无缺口也登记空数组。`sources` 只引用已登记路径、`dsh.md` 或 `dsh-evidence.md`。`tests/gaps.test.ts` 须通过，确保文件全集一致且缺口 id 双向对应。
4. **审批。** 新项标 `proposed`，由用户逐条确认 `confirmed` 或改判 `refuted`、`excluded`。仅 confirmed 驱动场景。清理或全量重扫也保留历史条目、状态和改判理由，直到每项均经用户处理。

`tests/` 另验证钉定解析与生成转换。
