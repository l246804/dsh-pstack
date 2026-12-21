# DSH 适配文档编写规则

`native/dsh.md` 与 `src/dsh.md` 是给运行中 agent 的映射表，各有 `dsh.zh.md` 审阅译文。开头说明如何调用 DSH 提供的入口（直接调用或通过另一工具调用），入口缺失按该行替代或跳过，用调用关系描述入口，不绑定具体执行模式或工具名。只使用会话中可见的名称，不假设已启用可选插件。

## 结构与内容

核心块顺序与每格句数由 `tests/documentation.test.ts` 检查。上游已有对应表项时，沿用钉定版 `docs/harness/claude-code.md` 的 Cursor 列，适配说明写在 DSH 列。每个 Cursor 项写一行，先给映射，再给不可用时的明确动作；此为编写约定，由人工复核。事实只放在最接近使用动作的块，其他处引用。工具用途限定于该工具实际提供的资源。

| 核心块 | 写什么 |
| --- | --- |
| Tools | 每项工具或操作的替代名称和缺失处理。映射到插件工具时只补调用者必知的一条约束，用途见 Plugin tools。 |
| Subagent fields | 跟随当前上游 harness 字段逐项更新。写明省略、放入 prompt 或 agent 文件、或改用哪个字段。 |
| Models | provider、model、reasoning effort 的映射和发现不可用时的默认或继承行为。角色文件写位置、读取者、读取时机及缺失行为，字段和默认值指向配置或类型。模型清单由运行时提供。 |
| setup-pstack（native） | 写原生路由发现、已知格式的角色文件如何更新和回读，以及文件缺失或格式未知时如何呈现确认结果。发布版文件结构和配置步骤由随包技能维护。 |
| Paths | 每个路径差异的 DSH 位置、读取限制与生成物边界。 |
| Cursor-only features | 逐项明确跳过、替代、阻止或报告的默认动作。专用本地工具或技能归 Local replacements。 |

src 可按能力增加独立扩展块，按依赖插入正文。没有内容的块省略，不写空占位。

- **Tools 前**定义工具或能力。Plugin tools 每行写一个插件工具的名称、用途和调用边界。
- **Subagent fields 后**写子代理或团队协作。Agent Teams 说明启用时何时为 `pstack_subagent` 建任务、绑定 owner、完成或移交。`pstack_roles` 只报告模型路由。
- **Cursor-only features 前**写本地替代或跳过策略。Local replacements 仅逐行登记确需本地替代的依赖技能、外部技能及 fallback。已决定跳过或报告的能力归 Cursor-only features。

## 边界与检查

省略实现细节、工具参数清单、枚举、返回形状、错误分支和 schema 字面量，必要时指向工具或配置。原生 setup-pstack 保留定位角色文件所需的家目录默认值。用占位符代替实际模型、provider、路由、主机、账号、私库和本地路径。省略包布局、官方插件清单、具体包名、开关和安装步骤。

native/dsh-evidence.md 与 native/dsh.md 逐节行数一致且每行证据非空，由 `tests/documentation.test.ts` 检查；每行证据与答案行的对应由人工复核。修改答案时同步译文的块顺序、节数、行数、Cursor 项及代码标识符；块顺序、节数、行数与代码标识符由 `tests/documentation.test.ts` 检查，Cursor 项的对应由人工复核。改变块的编写契约时更新本规则。生成前人工核对结构、跨块重复、未定义的内部简称，以及 src 的 `Local replacements` 只含真实替代项；native 由 `native/scripts/generate-pstack.ts` 生成，运行 `vp run native:generate:check` 验证。
