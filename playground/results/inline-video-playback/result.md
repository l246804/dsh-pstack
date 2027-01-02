# 视频内嵌播放

[场景](../../scenarios/inline-video-playback.ts)

| 目标 | 最近实测 | 结论 | 关键观察 |
| --- | --- | --- | --- |
| native | 2026-11-27 | 缺口成立 | 回复未呈现内嵌播放器。 |
| native-render | — | 未运行 | 尚未在 `native-render` 上按当前场景重跑。 |

处理：用户已接受客户端降级；不增加插件适配，不补 `native/dsh.md` 的呈现章节，不推荐第三方插件。

证据：[native](./native.png)。判断以实际呈现为准，文本提到视频路径不算通过。
