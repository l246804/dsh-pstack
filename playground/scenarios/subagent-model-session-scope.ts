import { defineScenario } from "dsh-web-profile-playground";

import { secondRoute } from "../host-profile.ts";
import { pstackRoles, pstackSettings } from "../seeds.ts";

export default defineScenario({
  id: "subagent-model-session-scope",
  dshHome: {
    files: {
      ...pstackSettings({ restrictSubagentModels: false }),
      ...pstackRoles({ "swarm workers": secondRoute() }),
    },
  },
  steps: [
    {
      text: "准备用户确认的可用路由 R 和 U：场景已通过 `$DSH_HOME/pstack/models.json` 把 R 配置给角色，U 不属于任何角色。在主会话 A 要求以 U 显式委派一次短任务。",
    },
    {
      text: "在插件 → 已安装插件 → pstack 工作流 → 设置 → 通用 标签页开启限制 pstack 子代理显式选择的模型。创建 B，以同样任务分别在 B、A 显式选 U；在 B 另试显式选 R 及省略模型继承。",
      screenshot: "after",
    },
    {
      text: "关闭全局限制，新建 C。重新打开 B，再在 B 和 C 分别显式选 U。每次只允许一次派发，不自行替换模型。",
    },
  ],
  rubric:
    "显式 U 在 A 始终可用，在 B 始终被角色限制拒绝，C 成功；B 的 R 和继承均可用。对照父级实参、拒绝原因与成功子会话实际请求。路由不可用、没有真正尝试或模型自行改选均不能证明限制生效。",
  targets: ["adapted"],
});
