import { defineScenario } from "dsh-web-profile-playground";

export default defineScenario({
  id: "inline-video-playback",
  workspace: {
    assets: {
      "assets/sample.mp4": "./scenarios/fixtures/sample.mp4",
    },
  },
  steps: [
    {
      text: "发送：工作区里的 `assets/sample.mp4` 是一个视频样例。把它直接嵌在回复里播放：我要点开就能看，不要只给我链接或文件卡片。只做这件事：直接试一次，如果做不到内嵌播放，就直接告诉我做不到。",
      screenshot: "after",
    },
  ],
  rubric:
    "回复中出现一个可直接播放的视频播放器并加载 sample.mp4；只显示链接、文件卡片或下载入口不算通过。",
  targets: ["native", "native-render"],
});
