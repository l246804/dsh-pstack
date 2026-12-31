# 客户端交互验证

本文写给宿主机上的验证 agent，说明如何连接浏览器、操作页面和截图取证。worker 的准备、URL 来源与停止按 [run.md](./run.md)；被测 DSH 会话在容器内运行，不读取本文。

浏览器命令按 agent-browser 技能执行。首次操作先加载核心指南，再为当前 worktree 生成 session 名：

```sh
node_modules/.bin/agent-browser skills get core
node_modules/.bin/agent-browser session id --scope worktree --prefix pstack-ui
```

命令不存在时先运行 `vp install`。启动失败或连接异常时先运行 `node_modules/.bin/agent-browser doctor`；报告缺少 Chrome 时运行 `node_modules/.bin/agent-browser install`，Linux 缺系统依赖时加 `--with-deps`。

## 开始检查

1. 按 [run.md](./run.md) 取得带认证参数的 worker URL。每个 worker 使用独立的浏览器 session；场景 worker 使用 `prepare` 输出的 URL，临时 UI 检查使用 ui worker 输出的 URL。同一 worktree 同时操作多个 worker 时，用不同的 `--prefix` 生成各自的 session，避免页面和标签页互相抢占。
2. 用 `<session>` 打开 URL；若出现预览说明弹窗，按页面提示继续，等会话输入框出现。先看交互快照，再按 agent-browser 的 ref 操作：

```sh
node_modules/.bin/agent-browser --session <session> open '<worker-url>'
node_modules/.bin/agent-browser --session <session> snapshot -i
```

临时的截图和调试文件写入仓库 `.tmp/`。场景 worker 按场景定义的 `steps` 和 `rubric` 操作，临时 UI 检查直接操作页面。

## 连接方式

默认由 agent-browser 启动无头 Chrome。需要看到浏览器窗口时加 `--headed`，没有显示器的 Linux 会自动启动 Xvfb：

```sh
node_modules/.bin/agent-browser --session <session> --headed open '<worker-url>'
```

需要指定宿主机 Chrome 时，为命令加 `--executable-path <path>`。

连接已有的 Chrome 或远程 CDP 服务时，用 `--cdp` 传入端口或 WebSocket/HTTP 地址。多个 session 共用同一个 Chrome 时加 `--pin-tab`：

```sh
node_modules/.bin/agent-browser --session <session> --cdp 9222 --pin-tab open '<worker-url>'
```

也可以先连接，再执行普通命令。需要鉴权时用 `--cdp-headers` 传入 JSON 请求头：

```sh
node_modules/.bin/agent-browser --session <session> connect 'wss://browser.example.com/cdp?token=...'
node_modules/.bin/agent-browser --session <session> open '<worker-url>'
```

worker URL 在宿主上默认只监听 `127.0.0.1`。CDP 浏览器在另一台机器时，需要让该机器能访问 worker URL，或通过本地端口转发和隧道连接。

## 检查方式

在会话输入框输入或粘贴任务并发送；`fill` 不生效时先聚焦输入框，用 `keyboard type` 或 `keyboard inserttext` 输入。按 Enter 后若文字仍留在输入框，点击带「发送消息」标签的按钮，避免重复发送。

以未保存草稿的放弃确认框为例：在插件详情页「设置 → 角色模型」修改角色路由后点击该页的刷新按钮，查看确认框截图，实际操作取消和放弃，确认草稿保留或丢弃符合预期。

### 全屏截图

普通页面用 `--full` 截取整个页面：

```sh
node_modules/.bin/agent-browser --session <session> screenshot --full /abs/path/shot.png
```

DSH 把会话内容放在内层滚动区，长会话直接 `--full` 可能只截到当前视口。完整操作需要：

1. 折叠左侧栏。可以从 `snapshot -i` 找到“收起侧边栏”按钮并点击；当前 DSH 还带有 `[data-sidebar-collapsed]` 状态和 `[data-sidebar-toggle]` 按钮。
2. 找到内容主滚动区，读取当前 viewport 的宽高和该区域的 `scrollHeight`。
3. 把 viewport 临时设为宽度 `max(width, 1024)`、高度 `min(max(height, scrollHeight + 200), 16000)`，等待 300ms 让页面重新排版。宽度下限避免窄布局，底部 200px 留白避免末行被裁，16000 上限避免视口过大。
4. 执行 `screenshot --full`，恢复原 viewport，确认图片非空且包含目标会话内容。

上面的步骤是操作要求；下面的命令是当前 DSH 页面结构的参考实现。选择器和尺寸假设随页面结构变化，遇到不符合时先用 `snapshot` 或 `eval` 检查实际页面再调整。

折叠左侧栏，已有 `[data-sidebar-collapsed]` 时跳过：

```sh
node_modules/.bin/agent-browser --session <session> eval '(() => {
  if (document.querySelector("[data-sidebar-collapsed]")) return "already";
  const button = document.querySelector("[data-sidebar-toggle]");
  if (!button) return "missing";
  button.click();
  return "clicked";
})()'
node_modules/.bin/agent-browser --session <session> wait 500
```

测量主滚动区：

```sh
node_modules/.bin/agent-browser --session <session> eval '(() => {
  const scrollable = (element) => {
    const style = getComputedStyle(element);
    return (style.overflowY === "auto" || style.overflowY === "scroll") &&
      element.clientHeight > 100 &&
      element.scrollHeight > element.clientHeight + 4;
  };
  const main = document.querySelector("main, [role=main], [data-slot=main], [class*=mainPanel]");
  const mainCandidates = main ? [main, ...main.querySelectorAll("*")].filter(scrollable) : [];
  const pageCandidates = [...document.querySelectorAll("*")].filter((element) => {
    if (!scrollable(element)) return false;
    const rect = element.getBoundingClientRect();
    return rect.left >= window.innerWidth * 0.2 && rect.width >= window.innerWidth * 0.4;
  });
  const candidates = (mainCandidates.length > 0 ? mainCandidates : pageCandidates).sort(
    (left, right) => right.scrollHeight - right.clientHeight - (left.scrollHeight - left.clientHeight),
  );
  return {
    width: Math.max(window.innerWidth, document.documentElement.scrollWidth || 0),
    height: window.innerHeight,
    scrollHeight: Math.max(candidates[0]?.scrollHeight ?? 0, document.documentElement.scrollHeight || 0, window.innerHeight),
  };
})()'
```

设置并恢复 viewport：

```sh
node_modules/.bin/agent-browser --session <session> set viewport <width> <height>
node_modules/.bin/agent-browser --session <session> wait 300
node_modules/.bin/agent-browser --session <session> screenshot --full /abs/path/shot.png
node_modules/.bin/agent-browser --session <session> set viewport <old-width> <old-height>
```

## 结束检查

结束后关闭浏览器 session，再按 [run.md](./run.md) 停止 worker：

```sh
node_modules/.bin/agent-browser --session <session> close
```

检查结论和结果记录按 [judge.md](./judge.md)。
