import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const edits: Record<string, readonly (readonly [RegExp, string | ((setup: string) => string)])[]> =
  {
    "skills/setup-pstack/SKILL.md": [
      [
        /^description: .*always-applied rule.*$/m,
        'description: Configure which models pstack uses per role and at what reasoning budget. Discover available routes and save role choices in DeepSeek Harness. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack\'s model choices.',
      ],
      [
        /^In DeepSeek Harness, read \[the DSH adapter\][\s\S]*?(?=^### 7\. Offer a verification skill)/m,
        (setup) =>
          `## Configure role models\n\n${setup}\n\nAfter setup, continue with the project verification offers below using the [DSH adapter](../../docs/harness/dsh.md) for tool and path mappings.\n\n`,
      ],
      [/^### 7\. Offer a verification skill/m, "## Offer a verification skill"],
      [/^### 8\. Offer a formal verification skill/m, "## Offer a formal verification skill"],
    ],
    "skills/poteto-mode/SKILL.md": [
      [
        /^\*\*Defaults for every `Task` call\.\*\* .*pstack-models\.mdc.*$/m,
        "**Defaults for every delegation.** Pass file pointers and select the preset the task needs. Query `pstack_roles` for the role's routes, including for Project workers. Use the code playbook's own role (`feature, refactoring`, `bug-fix`, `perf-issue`, or `hillclimb`), `judgment and prose` for prose or judgment, and `swarm workers` for mechanical edits and verification. Use the chosen route's `provider`, `model`, and optional `reasoning_effort` with `pstack_subagent`. An empty role or inherit entry uses the parent route. Omit the route fields in that case.",
      ],
      [
        /^\*\*Match the model to the job\.\*\* .*$/m,
        "**Match the model to the job.** Start from the role's configured route and keep the listed effort for panel seats. For other roles, adjust effort for the task using the route's advertised `efforts`. If a configured route is unavailable, explain the failure before using an alternative.",
      ],
      [
        /^- Code, prose, and judgment: `claude-opus-5-5-xhigh-fast`\.\n- Trivial mechanical edits: .*\n- Diverse review and design panels: .*\n\n/m,
        "",
      ],
    ],
    "skills/arena/SKILL.md": [
      [
        /^3\. Pick the runners .*pstack-models\.mdc.*$/m,
        "3. Query `pstack_roles` for `arena runners`. Run one candidate per configured entry, including inherit entries. With no configured runners, use two candidates on the parent route. Use each route's configured effort. If a route is unavailable, report it and drop the seat when at least two candidates remain. Otherwise ask the user how to fill the panel.",
      ],
      [
        /^After all Phase B candidates complete, .*pstack-models\.mdc.*$/m,
        "After all Phase B candidates complete, query `pstack_roles` for `arena cross-judge pool`. Use the first available explicit route in list order from a vendor other than the parent's. If the parent's vendor is unknown, use the first available explicit route and report that the vendor check could not run. Skip the judge and say why when no eligible route remains. While you read in Phase D, the readonly judge scores each candidate, by path label, on each rubric criterion and recommends a base.",
      ],
    ],
    "skills/swarm/SKILL.md": [
      [
        /^3\. Pick the worker model .*pstack-models\.mdc.*$/m,
        "3. Query `pstack_roles` for `swarm workers` and choose a configured route for the workers. An empty role or inherit entry uses the parent route. If the selected route is unavailable, report it before choosing another. For a model race, name each arm's model up front. Pick each worker's effort per the Subagents section of the **poteto-mode** skill.",
      ],
    ],
    "skills/interrogate/SKILL.md": [
      [
        /Read the `interrogate reviewers` line in place of `arena runners`\./,
        "Query `pstack_roles` for `interrogate reviewers` in place of `arena runners`.",
      ],
    ],
    "skills/poteto-help/SKILL.md": [
      [
        /^- No .*pstack-models\.mdc.*$/m,
        "- Use `pstack_roles` to check what is configured. An unconfigured role inherits the parent route.",
      ],
      [/When the model rule is missing and it matters/, "When relevant roles are unconfigured"],
      [
        /every role keeps its default model until they run `\/setup-pstack`/,
        "unconfigured roles inherit the parent route",
      ],
      [
        /^1\. Install with .*\n2\. Run \[`\/setup-pstack`\].*$/m,
        "1. Install dsh-pstack in DeepSeek Harness.\n2. Run [`/setup-pstack`](../setup-pstack/SKILL.md) or open Role models in the plugin configuration. Both save the same role configuration. In a Session, setup also offers project verification skills when needed.",
      ],
      [
        /^\| A new model choice had no effect \| .*$/m,
        "| A new model choice had no effect | Query `pstack_roles` to check the saved route. Run `/setup-pstack` or use the Role models settings to update it. |",
      ],
    ],
    "docs/guide/01-setup.md": [
      [
        /^## Install the plugin\n[\s\S]*?(?=^## Pick your models)/m,
        "## Install the plugin\n\nInstall dsh-pstack for DeepSeek Harness using the [project README](https://github.com/l246804/dsh-pstack#readme).\n\n",
      ],
      [
        /^\[`\/setup-pstack`\].*pstack-models\.mdc[\s\S]*?(?=^## Accept the verification offers)/m,
        "[`/setup-pstack`](../../skills/setup-pstack/SKILL.md) discovers available routes and asks you to confirm your choices before saving. You can also open **Role models** in the plugin configuration. An unconfigured role inherits the parent route. A panel list sets the number of candidates, and `swarm workers` supplies routes for `/swarm`. See [role configuration](../harness/dsh.md#setup-pstack) for the file format and how to check saved routes.\n\n",
      ],
      [/^After setup, start a new chat\. The model rule applies to new sessions\.\n\n/m, ""],
    ],
    "README.md": [
      [
        /^that's it\. the other skills are situational, .*$/m,
        "that's it. the other skills are situational, and the mode skill uses them for you as needed. in DeepSeek Harness, an unconfigured pstack role inherits the parent route. set role models with [`/setup-pstack`](./skills/setup-pstack/SKILL.md) or the plugin's Role models settings.",
      ],
      [
        /detects your models and writes a config rule\./,
        "discovers available routes and saves your role choices.",
      ],
      [
        /^models are configurable too\..*\n\nwhen a default changes, a rule written before the change.*$/m,
        "models are configurable too. type [`/setup-pstack`](./skills/setup-pstack/SKILL.md) to update the role configuration. pstack queries `pstack_roles` for saved routes. roles without a configured route inherit the parent route.",
      ],
    ],
  };

export const packedRoleDocPaths = Object.keys(edits);

export function writePackedRoleDocs(source: string, output: string): void {
  const adapter = readFileSync(join(output, "docs/harness/dsh.md"), "utf8");
  const setup = /^## setup-pstack\n\n([\s\S]+?)(?=^## Paths)/m.exec(adapter)?.[1]?.trimEnd();
  if (!setup)
    throw new Error("The DSH adapter must include setup-pstack instructions before Paths");

  for (const [path, replacements] of Object.entries(edits)) {
    let markdown = readFileSync(join(source, path), "utf8");
    for (const [pattern, replacement] of replacements) {
      if (!pattern.test(markdown)) {
        throw new Error(
          `Update the DSH role instructions for ${path}: ${pattern} no longer matches`,
        );
      }
      markdown = markdown.replace(pattern, () =>
        typeof replacement === "string" ? replacement : replacement(setup),
      );
    }
    const destination = join(output, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, markdown);
  }
}
