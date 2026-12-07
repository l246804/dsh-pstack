# Poteto 统一单次委派入口并关闭原生 fork

Poteto 开启时，单次子代理委派统一经 `pstack_subagent`，模型发现走 pstack 的目录。关闭原生 `subagent_fork`，避免继承对话的单次委派绕过插件的路由校验。需要上下文时，由父代理在任务说明中交代。

## 考虑过的方案

旧 ADR-0016 把 `agent_preset` 当成 fork 的替代。预设选择子代理的人格、工具和沙箱，对话继承则由 DSH 的 fork provider 提供。现有 Poteto 工作流通过独立任务说明交接所需上下文，因此保留对 fork 的限制。

`workflow` 和 `ralph` 仍可用。它们提供脚本编排，插件没有对应入口。脚本中的角色路由由调用方负责。
