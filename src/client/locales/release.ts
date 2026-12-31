/** Copy for the release-notes upgrade dialog and shared reader. */

const en = {
  dialogTitle: "Release notes",
  versionSwitchLabel: "Switch release notes version",
  langEnglishHint: "Switch to English notes",
  langZhHint: "切换为中文说明",
  currentVersionTag: "Current",
  menuNeedsMigration: "Migration",
  updatedSinceHint: "Updated from v{from}",
  updatedToCurrentHint: "Current release",
  fallbackMissingZh: "Chinese notes aren't available for this version; showing English.",
  fallbackMissingEn: "English notes aren't available for this version; showing Chinese.",
  emptyList: "No release notes are available yet.",
  loading: "Loading release notes…",
  loadFailed: "Could not load release notes: {message}",
  retry: "Retry",
  close: "Close",
  later: "Later",
  acknowledge: "Got it",
  ackFailed: "Could not mark release notes as read: {message}",
  copyCode: "Copy code",
  copiedCode: "Copied",
  codeBlock: "Code",
  wrapCode: "Wrap lines",
  unwrapCode: "Unwrap lines",
  footnotes: "Footnotes",
} as const;

const zh = {
  dialogTitle: "发布说明",
  versionSwitchLabel: "切换发布说明版本",
  langEnglishHint: "Switch to English notes",
  langZhHint: "切换为中文说明",
  currentVersionTag: "当前版本",
  menuNeedsMigration: "需迁移",
  updatedSinceHint: "自 v{from} 更新",
  updatedToCurrentHint: "当前版本",
  fallbackMissingZh: "该版本暂无中文说明，当前显示英文",
  fallbackMissingEn: "该版本暂无英文说明，当前显示中文",
  emptyList: "暂无可用发布说明",
  loading: "正在加载发布说明…",
  loadFailed: "加载发布说明失败：{message}",
  retry: "重试",
  close: "关闭",
  later: "稍后再看",
  acknowledge: "知道了",
  ackFailed: "确认发布说明已读失败：{message}",
  copyCode: "复制代码",
  copiedCode: "已复制",
  codeBlock: "代码",
  wrapCode: "自动换行",
  unwrapCode: "取消换行",
  footnotes: "脚注",
} as const satisfies Record<keyof typeof en, string>;

export type ReleaseKey = keyof typeof en;

export const release = { en, zh } as const;
