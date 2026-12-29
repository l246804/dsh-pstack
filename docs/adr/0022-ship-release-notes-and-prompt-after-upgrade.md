# 随包归档发布说明并在升级后弹窗提示

git 历史、GitHub Release 和插件弹窗各写一份正文容易漂移，用户升级后也不知道行为变了哪里。发布说明直接写成 `docs/releases/<version>.md` 与 `docs/releases/<version>.zh.md` 提交并随 npm 包分发，不设根目录确认稿，tag 后无清理提交，三处同源；正文按性质分固定 `###` 小节、按模块 scope 分层，`playground` 等内部项统一归 `🛠️ 内部` 并去掉维护者后缀，确认纪律继续适用 [ADR-0005](./0005-confirm-release-notes-before-tagging.md)。Host 启动时缓存 `activeVersion`，按跨 profile 的 `lastSeenReleaseVersion` 判断是否弹窗，区分持久写入的「知道了」与只写标签页 `sessionStorage` 的「稍后再看」，全新安装（`settings.json` 与 `models.json` 均不存在）静默记基线、老用户首次升级只看当前版本。弹窗与 GitHub Release 中的相对链接改写为 `package.json` `repository` 对应 tag 下的绝对链接，因为宿主 `MarkdownText` 只渲染 http(s) 链接。

## 考虑过的方案

- 沿用根 `RELEASE.md` 并在 tag 后提交 `chore(release): remove released notes`：多出清理提交，npm 包内拿不到正文，弹窗只能另找数据源；归档永久保留可同时服务三处出口。
- 触发弹窗时重读磁盘 `package.json.version`：在线更新先替换磁盘包而无 HMR 时进程仍是旧版，会把磁盘新版本误当成正在运行的版本提前弹窗。
- 关闭弹窗的所有方式都持久写 `lastSeenReleaseVersion`：误触遮罩或点「稍后再看」后就再也收不到提醒；拆开两种写入可避免漏看，同时避免旧标签页回执覆盖新版本（Host 只接受等于 `activeVersion` 且不小于已记录版本的回执）。
- 用 `sessionPersistence.list()` 的 `eventCount` 判断是否有历史会话：DSH 默认 JSONL 持久化后端的 `list()` 快照不提供 `eventCount`，导致没生成 `models.json` 的老用户被误判为全新安装而静默记基线；改为只看本地 `settings.json` / `models.json` 是否存在后不再依赖持久化后端字段，也省去每次查询全量扫描会话的开销。
- 本地演练靠 `bumpp --no-commit`：bumpp 12 在 `tag` 或 `push` 开启时仍会自动 commit 和 tag，且在执行钩子前就改写 `package.json`；改由 `release.sh --dry-run` 直接运行只读预演，不调用 bumpp、不写文件也不执行 git 写操作。
