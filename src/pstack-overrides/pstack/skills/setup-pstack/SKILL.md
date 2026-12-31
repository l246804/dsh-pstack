---
name: setup-pstack
description: Configure pstack role models in DeepSeek Harness. Use for /setup-pstack, choosing models or reasoning efforts for roles, or finding the shared budget settings.
---

# Setup pstack

1. Call `pstack_models` for available routes and `pstack_roles` for role names and shapes. If discovery is unavailable, ask the user for their available routes. Use the [DSH adapter](../../docs/harness/dsh.md) to resolve how to call these tools and ask for confirmation. Resolve the adapter link relative to the directory containing this skill's `SKILL.md`.
2. Read the existing role configuration at `$DSH_HOME/pstack/models.json`. DSH home defaults to `~/.dsh` when `DSH_HOME` is unset or blank. Start with the saved choices, or with roles inheriting the parent route on first setup.
3. Show the proposed changes and ask the user to confirm. Use advertised efforts for individual routes and preserve untouched roles and the saved `budget`. A role accepts one route or an ordered list according to its shape. For shared budget presets, direct the user to **Adjust budget** under **Role models** in the plugin configuration.
4. Save the complete confirmed document to `$DSH_HOME/pstack/models.json`, creating the directory if needed. Use version 2 JSON, with an optional `budget` string and a `roles` object mapping role names to arrays. The example shows an explicit route and an inherit entry using placeholder route values.

   ```json
   {
     "version": 2,
     "roles": {
       "bug-fix": [{ "kind": "route", "provider": "example-provider", "model": "example-model", "effort": "example-effort" }],
       "judgment and prose": [{ "kind": "inherit", "alias": "inherit-parent" }]
     }
   }
   ```

5. Query `pstack_roles` again. For each changed role, compare the entries after `routes=` in order. Match explicit routes by `provider`, `model`, and optional `reasoning_effort` (the file's `effort`). An inherit entry appears as `inherit-parent`. A role left unconfigured reports `no configured route`. Report success once the routes agree. If the file cannot be read or saved, or readback fails, report the failure and offer **Role models** in the plugin configuration.

## Offer project verification skills

If the project lacks a way for agents to verify real app behavior, such as an existing harness or a `verify-*` skill, offer `/create-verification-skill` once. Separately, if it lacks a formal verification skill, offer `/create-formal-verification-skill` once. Invoke each skill the user accepts.
