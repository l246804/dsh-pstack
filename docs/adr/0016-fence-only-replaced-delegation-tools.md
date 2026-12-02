# Poteto 只限制插件已经替代的委派动作

Poteto 开启时，将普通子代理委派及其 fork 形式交给 `pstack_subagent`，原生的 `subagent` 和 `subagent_fork` 因而受限。是否限制其他工具取决于插件能否承接同一动作。

## 考虑过的方案

`workflow` 等编排工具也能为子任务选模型，但 pstack 没有等价的脚本编排能力。一并禁用会让会话失去扇出能力，角色路由的选择责任仍由调用方承担。
