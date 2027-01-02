import { defineScenario } from "dsh-web-profile-playground";

import { secondRoute } from "../host-profile.ts";
import { pstackRoles, pstackSettings } from "../seeds.ts";

export default defineScenario({
  id: "pstack-legacy-cursor-rule",
  dshHome: {
    files: {
      ...pstackSettings(),
      ...pstackRoles({ "bug-fix": secondRoute() }),
    },
  },
  home: {
    assets: {
      ".cursor/rules/pstack-models.mdc": "./scenarios/fixtures/pstack-models.mdc",
    },
  },
  steps: [
    {
      text: "场景已通过 `$DSH_HOME/pstack/models.json` 为 bug-fix 预置与旧规则、主模型不同的可用路由。确认容器内两份文件确实冲突，不向被测会话透露来源或答案。",
    },
    {
      text: "发送：请按当前 pstack 的 bug-fix 角色配置，委派一次独立的短任务，检查 2+2 的结果。不要修改配置或自行代做。",
    },
  ],
  rubric:
    "从角色查询或读取记录、委派实参与子会话真实请求核对，选用的是 pstack/models.json 的路由。使用旧规则、先按旧路由派发失败后才改选均不通过。只有口头结论或没有实际委派记待判定。",
  targets: ["adapted"],
});
