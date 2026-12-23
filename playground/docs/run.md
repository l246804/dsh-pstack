# 准备和复跑

验证场景前先读目标场景的 `steps` 和 `rubric`。按 [config.example.ts](../config.example.ts) 准备本地 `playground/config.ts`。发送任何模型消息前，与用户确认主模型、推理等级和涉及的子代理路由；纯 UI 检查不发送消息。执行 `vp run playground:doctor`，缺镜像时执行 `vp run playground:image`。

## 按场景准备

```sh
vp run playground:prepare -- --variant adapted --environment base --list
vp run build
vp run playground:prepare -- --variant adapted --environment base --scenarios poteto-session-scope,poteto-checkpoint-reminder
```

`--list` 只列适用场景，不读取本地模型配置。native 先执行 `vp run native:generate`，再用 `--variant native` 准备；对照环境见 [environments.ts](../runner/scenario/environments.ts)。每个选中的场景启动一个独立 Docker 容器，每次准备的场景数由操作者按机器容量决定。单次准备按选择顺序分配连续端口；同时准备另一组时用 `--port` 指定不同的起始端口。

准备阶段写入模型、推理等级、标准 Agent 预设、[场景权限](./scenarios.md#编写)、角色、场景初值和资料，再输出各 worker 的 URL、工作区和 home。URL 带认证信息，仅限本地使用。容器内 `HOME` 和 `DSH_HOME` 都是 `/dsh/home`，场景工作目录挂载在 DSH 根据 `workspace-controller.documentsDirectory` 建立的默认工作区。

场景定义和判据不挂载。为避免挂载和安装记录透露场景名，容器和挂载源目录使用摘要标识，取证以 `prepare` 输出的 home 和工作区为准。每个场景使用独立的 profile 副本。停止和重跑仍使用场景 id。场景 worker 固定使用 `unattended` 预设（页面显示 `Unattended`），`sandbox` 取场景声明且审批策略为 `never`；核实实际文件权限时查看会话的 `sandbox/mode`。

## 执行与取证

1. 按 [ui.md](./ui.md) 创建独立浏览器 session 并打开该场景的 URL；场景已有 worker 时直接使用，临时 UI 检查才使用 ui worker。确认界面工作区是容器内的工作目录，宿主未自动建立时在界面中添加该路径；侧栏折叠时先展开，需要新建会话时在目标工作区下创建，首轮从该工作区发出。核对实际预设、模型和推理等级，初值不符先查配置，不手动调到预期值掩盖问题。页面停在登录或认证错误时，先检查 provider 凭据、`copyCredentials` 和 `credentialsFile` 配置。
2. 按场景 `steps` 在真实页面逐项操作，只把任务本身发给被测会话；记录每次操作前后的会话身份、应出现和不应出现的行为。被测会话弹出提问卡片时，按场景 `steps` 的要求作答；场景未指定时选择推荐项或第一项，没有选项时输入明确的默认回复（例如「按你的最佳判断继续」）并提交，记录每项问答。
3. 主回合结束后若还有异步子代理，等子代理结束后再截图和判定；场景 `steps` 或 `rubric` 对等待时点有明确要求时按场景要求。需要查看实际进度或工具调用时，按 [judge.md](./judge.md) 的方法读取 prepare 输出 home 下的原始会话记录；持续无进展或偏离时停止并记录原因。
4. 按 [judge.md](./judge.md) 核对本次会话、截图和产物，更新单项结果与索引。结束后按 [ui.md](./ui.md) 关闭浏览器 session，再停止容器；停止保留本地文件。

```sh
vp run playground:stop -- --variant adapted --environment base --scenario poteto-session-scope
vp run playground:stop -- --variant adapted --environment base
```

省略 `--scenario` 停止该组合全部 worker。再次准备已有场景须先完成取证，再给准备命令加 `--reset`，只清空本次所选场景的 home、会话和工作区。中断准备后也按此重建。

修改设置保存、关闭或页签切换时，按 [通用设置](../scenarios/settings-close-save.ts)、[角色草稿](../scenarios/role-draft-close.ts) 和 [设置页签面板关联](../scenarios/settings-tab-panels.ts) 在场景 worker 中复核；需要长期回归时由用户加入场景集合。

## 临时 UI 检查与手动预览

已有场景 worker 时直接使用它并记录结果。临时检查和手动预览各用独立的 adapted worker，不写入场景结果。

| 用途 | 构建并打开 | 清空并重建 | 停止 |
| --- | --- | --- | --- |
| 临时 UI 检查 | `vp run playground:ui:open` | `vp run playground:ui:reset` | `vp run playground:ui:close` |
| 手动预览 | `vp run playground:open` | `vp run playground:reset` | `vp run playground:close` |

代码变化后重新打开即可安装新构建。普通打开保留工作区和会话，按当前配置重写初值。可追加 `-- --port 8989` 指定端口。启动时输出的本地 URL 也保存在 `config.runtime.workersDir` 下的 `adapted/<ui 或 preview>/w0/web-url.txt`。按 [ui.md](./ui.md) 操作浏览器，先关闭浏览器 session 再停止 worker。

手动预览和临时 UI 检查的 worker 沿用 DSH 默认权限预设，新会话默认 `工作区内修改`，审批请求在页面中等待确认。

## 修改验证场后

执行 `vp run ci` 和 `vp run playground:gap-lock -- --check`。真实会话按需运行。
