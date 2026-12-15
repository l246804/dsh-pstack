# 准备和复跑

先读场景的前置条件和判据。按 [config.example.ts](../config.example.ts) 准备本地 `playground/config.ts`。发送任何模型消息前，和用户确认主模型、推理等级和涉及的子代理路由。纯 UI 检查不发送消息。执行 `vp run playground:doctor`；缺镜像时执行 `vp run playground:image`。

## 按场景准备

```sh
vp run playground:prepare -- --variant adapted --environment base --list
vp run build
vp run playground:prepare -- --variant adapted --environment base --scenarios poteto-session-scope,poteto-checkpoint-reminder
```

`--list` 只列适用场景，不读取本地模型配置。native 先执行 `vp run native:generate`，再用 `--variant native` 准备；对照环境见 [environments.ts](../runner/scenario/environments.ts)。每个选中的场景启动一个独立 Docker 容器，每次准备的场景数由操作者按机器容量决定。单次准备按选择顺序分配连续端口；同时准备另一组时用 `--port` 指定不同的起始端口。

准备阶段写入模型、推理等级、标准 Agent 预设、权限、角色、场景初值和资料，再输出各 worker 的 URL、工作区和 home。URL 带认证信息，仅限本地使用。容器内 `HOME` 和 `DSH_HOME` 都是 `/dsh/home`，场景工作目录挂载在 DSH 根据 `workspace-controller.documentsDirectory` 建立的默认工作区，路径以命令输出为准。场景目录与判据不挂载。

## 执行与取证

1. 验证 agent 按 [ui.md](./ui.md) 的浏览器步骤直接打开该场景的 URL，给每个 worker 使用独立浏览器 session。不要另开 ui worker。确认工作区是容器内的工作目录；宿主未自动建立时在界面中添加该路径。核对实际预设、模型和推理等级，若初值不符先查配置，不手动调到预期值掩盖问题。
2. 在真实页面逐项执行场景的 `steps`，只发送任务本身。记录每次设置变化前后的会话身份、操作、应出现和不应出现的行为。按页面与实际进度决定何时继续；持续无进展或偏离时停止，记录原因。
3. 按 [judge.md](./judge.md) 核对本次会话、截图及产物，更新单项结果和索引。关闭浏览器 session，再停止容器。停止保留本地文件。

```sh
vp run playground:stop -- --variant adapted --environment base --scenario poteto-session-scope
vp run playground:stop -- --variant adapted --environment base
```

省略 `--scenario` 停止该组合全部 worker。再次准备已有场景须先完成取证，再给准备命令加 `--reset`，只清空本次所选场景的 home、会话和工作区。中断准备后也按此重建。

## 手动预览

`vp run playground:open` 构建并启动独立的 adapted/preview，`-- --port 8989` 可指定端口。普通打开保留工作区和会话，按当前配置重新写入初值；`playground:reset` 清空后重建，`playground:close` 停止。临时客户端交互检查使用独立的 [adapted/ui](./ui.md)。

修改验证场后执行 `vp run ci` 和 `vp run playground:gap-lock -- --check`。真实会话按需运行。
