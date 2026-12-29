# 手动技能目录维护

快捷入口收录需要用户手动选择或触发的操作。插件内另有开关或设置页时照常登记。审计范围为生成树 `native/pstack/skills/` 与 `src/pstack-overrides/pstack/skills/` 合并后随包交付的 pstack 技能。

## 提取与检查

```sh
vp run skills:audit
mkdir -p .tmp
vpx scripts/manual-skills.ts --json > .tmp/manual-skills.json
vp run skills:check
```

`vp run skills:audit` 逐项列出技能归类（手动条目附登记的收录原因），并在末尾汇总随包技能数和手动入口数。JSON 报告包含随包技能描述、调用限制、引用文件与行号、工作流依据、仅描述原因、手动收录原因和排除原因。`--check` 遇到未复核情况以非零状态退出，已接入 `vp run ci`。测试覆盖新增技能、引用删除和描述变化。

脚本提取事实，人工复核引用语义：

- `poteto-mode/` 下的 Markdown 是工作流来源，包括入口、playbook、worker 和附属说明。入口的 Principles 标题按其声明映射到技能名；显式给出的名称优先。
- 其他技能中的提及也会列入报告，但不自动算作工作流覆盖。被提及不决定技能是否登记，`teach` 即属手动调用而非工作流覆盖。
- 已复核的间接引用记录在 `scripts/manual-skills.review.json`。当前 Type System Discipline 会引用 `typescript-best-practices`；检查要求前者已经由工作流覆盖，并且引用仍存在。
- `described` 登记只被工作流描述、没有自动调用的技能，如 `poteto-mode` 与 `setup-pstack`。登记项必须列在 `src/client/skills/catalogue.ts` 中，且不能重复或与排除项重叠；这类提及不计入工作流依据。
- `manual` 登记手动菜单条目的收录原因，与 `described` 并行。审计要求 `src/client/skills/catalogue.ts` 中的每个条目都有原因非空的对应记录；记录指向目录之外的技能视为过期，重复记录同样报错。
- 手动入口与工作流调用可以并存。判定标准是使用方式而非引用位置：只要用户会把它当作独立操作手动选择，即使工作流也会自动调起（如 `no-comments` 在提交审查前由 poteto-mode 调起，也可对任意 diff 手动触发），就保留工作流依据并登记在目录中；只有不含调起的说明性提及才登记为 `described`。
- 排除项必须写明理由。目前只有 `make-bot-ui`，它依赖适配答案明确舍弃的 Cursor 云服务。
- `user-invocable: false` 的技能不能进入快捷入口；`disable-model-invocation: true` 仅作为报告事实保留，因为 DSH 适配约定允许工作流读取被目录隐藏的技能文件。

## 随包技能变更时

1. 上游升级或本地替换文件的描述、调用配置、工作流引用发生变化时，运行审计并核对对应 diff。新增技能须进入手动目录、由工作流覆盖或附上明确排除理由；新加入手动目录的技能还须在 `manual` 一节写明收录原因，审计会强制要求。删除或改名时同步对应的目录条目和复核记录。
2. 工作流来源变化会使 `routingDigest` 不匹配。阅读发生变化的来源，重新确认哪些提及表示工作流使用，以及间接引用和排除是否仍成立，再将 JSON 报告中的摘要写入 `scripts/manual-skills.review.json`。摘要覆盖 `poteto-mode/` 的全部 Markdown 和已复核间接引用的来源；它要求语义复核，不证明模型一定会执行技能。
3. 上游升级后重新过一遍菜单收录：以 `vpx scripts/manual-skills.ts --json` 的完整输出为候选池，对照全部随包技能逐项提出「是否该进菜单 + 一句原因」，人工复核通过后才把采纳的原因写入 `scripts/manual-skills.review.json` 的 `manual` 一节，再由 `vp run skills:check` 核对覆盖。
4. 手动技能记录在 `src/client/skills/catalogue.ts`，本地化用途、分组文案和完整译文在 `src/client/locales/skills.ts`。用途用一句话说明技能做什么，关键信息放在开头。随包描述或 `user-invocable` 变化时，先阅读技能正文，核对各已登记语言版本中的用途和描述，再更新目录。
5. 运行 `vp run ci`。调整布局或交互后，按[客户端交互验证](../playground/docs/ui.md)检查搜索、悬浮和聚焦描述、触屏选择、键盘、窄屏以及草稿插入。

目录覆盖和描述一致不等于技能执行验证。技能正文的行为与宿主能力要求仍需在上游升级审查中核对；真实模型验证另走 playground。
