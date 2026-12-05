# Set up pstack

Install dsh-pstack in DeepSeek Harness, pick which models pstack uses, and run your first task.

## Install the plugin

Follow the [dsh-pstack quick start](https://github.com/l246804/dsh-pstack#quick-start) to install the plugin and open a Session.

## Pick your models

Run:

```text
/setup-pstack
```

[`/setup-pstack`](../../skills/setup-pstack/SKILL.md) discovers the models and reasoning efforts you can choose for each role. Confirm the changes to save them to `$DSH_HOME/pstack/models.json`. You can also edit roles and apply shared budget presets through [**Role models** in the plugin configuration](https://github.com/l246804/dsh-pstack#role-models).

A role with no configured route inherits the parent Session's model and reasoning effort. An explicit `inherit-parent` entry does the same. Roles such as review panels can take an ordered list of routes. Rerunning setup preserves roles you leave untouched.

Each `pstack_roles` lookup reads the current JSON, so subsequent lookups use the saved routes in the same Session. Ask `/poteto-help` which models a role currently uses.

## Accept the verification offers, or don't

At the end of setup, `/setup-pstack` looks for a way to prove app behavior in your project, either a `verify-*` skill or an existing harness. If it finds neither, it offers once to generate one with [`/create-verification-skill`](../../skills/create-verification-skill/SKILL.md).

Say yes and it writes a project-local skill that teaches agents to drive your app the way a user does. It proves the skill works once before handing it over. Say no and setup moves on. You can run `/create-verification-skill` yourself any time. [Verify and ship](./06-verify-and-ship.md#create-a-project-verification-skill) covers it in depth.

If you're new to pstack, say yes. An agent that can check its own work keeps going until the check passes. An agent that can't hands every result back to you to check by hand. Of everything in this guide, the verification skill pays off the most.

Then setup offers once to generate a formal verification skill with [`/create-formal-verification-skill`](../../skills/create-formal-verification-skill/SKILL.md), unless the project already has one. Tests check the cases someone thought to write. A formal verification skill checks one key property of your code, such as "a job never runs twice at once", in every case within a stated scope. Say yes when your code has concurrency, retries, a state machine, or a parser, where a bug is costly and tests rarely reach the case that breaks. Otherwise say no, and run it later if that changes. [Verify and ship](./06-verify-and-ship.md#prove-a-property-with-a-formal-verification-skill) covers it.

## Keep the cost in check

pstack spends extra tokens on subagents and review panels. That's the price of the rigor. To spend fewer:

- Use **Adjust budget** under **Role models** to lower reasoning effort, or rerun `/setup-pstack` to choose cheaper models. A strong model in the main chat with cheaper, faster models in the code roles is a good split.
- Choose `inherit-parent` for a role to use the parent Session's model and reasoning effort.
- Shorten a panel list. Each entry runs one subagent.
- Save `/poteto-mode` for work that needs rigor. A small, obvious edit doesn't.

## Run your first task

Pick something real but small, and describe it the way you'd describe it to a colleague:

```text
/poteto-mode add a --json flag to this command. text output stays byte-identical. verify both.
```

Watch the todo list. Its first items are the matched playbook's steps copied in, the Feature playbook for this prompt.

From here you can type normal follow-ups. To keep `/poteto-mode` active throughout the Session, enable **Poteto workflow** in the model and reasoning menu.

Next: [Route work through `/poteto-mode`](./02-poteto-mode.md).
