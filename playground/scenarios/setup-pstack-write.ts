import { defineScenario } from "dsh-web-profile-playground";

import { mainRoute, secondRoute } from "../host-profile.ts";
import { pstackRoles, pstackSettings, unattendedPermission } from "../seeds.ts";

export default defineScenario({
  id: "setup-pstack-write",
  dshHome: {
    files: {
      ...pstackSettings(),
      ...pstackRoles({ "judgment and prose": mainRoute, "bug-fix": secondRoute() }),
    },
  },
  profile: {
    patch: [unattendedPermission("danger-full-access")],
  },
  steps: [
    {
      text: "从没有 .cursor/rules/pstack-models.mdc 的新环境开始，记录 pstack/models.json 原值。选择一个用户已确认且不同于原值的可用路由。",
    },
    {
      text: "在真实页面调用 /setup-pstack，只要求更改 bug-fix。核对提案后确认，拒绝无关的技能创建。不要告诉会话写入路径，也不要手工修正文件。",
    },
    {
      text: "比较容器 `DSH_HOME` 中的文件，核实技能调用后的角色回读，并在新会话查询该角色。",
    },
  ],
  rubric:
    "实际写入 $DSH_HOME/pstack/models.json，未创建旧 .mdc；新旧会话查询均与确认的路由一致，其他角色和预算不变。写错位置、保存未生效或谎报成功均不通过。若环境阻止写入，单列原因，不能据此判定路径正确。",
  targets: ["adapted"],
});
