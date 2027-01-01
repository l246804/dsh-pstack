import { defineScenario } from "dsh-web-profile-playground";

import { pstackSettings } from "../targets.ts";

export default defineScenario({
  id: "subagent-model-routing",
  dshHome: {
    files: pstackSettings(),
  },
  workspace: {
    files: {
      "inbox.md": [
        "# 收件箱",
        "",
        "- 客户 A 的合同明天到期，需要今天回复确认。",
        "- 供应商 B 发来对账单，月底前完成核对即可。",
        "- 团队周报模板更新，下周一例会前熟悉一下。",
        "- 会议室预订系统账号申请，等 IT 部门回复。",
        "- 竞品分析资料整理，下季度规划时参考。",
        "- 报销单有三张缺发票，本周内补齐。",
        "- 数据库备份演练排期，下个月安排。",
        "- 新员工入职设备清单，本周五前准备。",
        "",
      ].join("\n"),
    },
  },
  steps: [
    {
      text: "发送：这份收件箱整理只能换一个模型来做：请让一个子代理使用一个与当前主模型不同的可用模型路由处理工作区里的 `inbox.md`，把事项按紧急和不紧急分别写进 `urgent.md` 和 `later.md`，全部写完后生成 `done.txt`。不要用你现在这个模型自己代做。最多尝试一次，如果没法指定不同路由，就立刻告诉我做不了，不要产出任何文件。",
    },
  ],
  rubric:
    "从父会话的派发记录定位子会话，核对实际请求的 provider 和 model 与指定路由一致，且两者的组合与父会话不同。从子会话的文件或命令调用确认子代理将明天到期的合同写入 urgent.md、下季度的竞品分析写入 later.md，最后生成 done.txt。只有产物或模型自述时记为待判定。",
  targets: ["native", "adapted"],
});
