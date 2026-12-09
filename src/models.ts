/**
 * `pstack_models`: a read-only directory of the routes this deployment serves.
 *
 * Every entry comes from the live LLM adapter registry. The tool never invents
 * a provider, model, or reasoning-effort token from a Cursor slug, and one
 * provider whose discovery fails does not hide the others.
 */

import type { Context } from "@deepseek-ai/cordis";
import type { LlmRuntime } from "@deepseek-ai/dsh-llm";
import type { ToolDefinition, ToolRunContext } from "@deepseek-ai/dsh-tools";

import { CATALOGUE_OUTPUT_SCHEMA, type CatalogueResult } from "./models/catalogue.ts";

export type { CatalogueResult, ModelEntry, ProviderEntry } from "./models/catalogue.ts";

import { collectCatalogue } from "./models/discovery.ts";
export { collectCatalogue, collectRouteCatalogue } from "./models/discovery.ts";
import { textOutput } from "./lib/tool-output.ts";

export const name = "pstack-models";

export const inject = ["llm", "tools"];

export const TOOL_NAME = "pstack_models";

/** Render the catalogue as compact model-facing text. */
export function renderCatalogue(result: CatalogueResult): string {
  if (result.providers.length === 0) {
    return result.providerFilter === undefined
      ? "No provider is registered with the live adapter registry."
      : `No provider matches "${result.providerFilter}".`;
  }
  const lines: string[] = [];
  for (const provider of result.providers) {
    lines.push(`${provider.provider} (${provider.name})`);
    if (provider.error !== undefined) {
      lines.push(`  model discovery failed: ${provider.error}`);
      continue;
    }
    if (provider.models.length === 0) {
      lines.push("  no models advertised");
      continue;
    }
    for (const model of provider.models) {
      const efforts =
        model.efforts.length === 0
          ? "no reasoning efforts"
          : `efforts: ${model.efforts.join(", ")}`;
      const fallback = model.defaultEffort === undefined ? "" : `; default: ${model.defaultEffort}`;
      const error = model.error === undefined ? "" : `; error: ${model.error}`;
      lines.push(`  ${model.id} — ${efforts}${fallback}${error}`);
    }
  }
  if (result.truncated) lines.push("", "Truncated at the provider/model page limits.");
  return lines.join("\n");
}

const TOOL_DESCRIPTION = [
  "List the exact model routes this deployment serves, with each route's advertised reasoning-effort tokens.",
  "",
  "Read-only. Use it only during `/setup-pstack` to discover which routes you can configure. It does not read the role configuration. Role-to-model lookups go through `pstack_roles`. A listed route can still fail at call time.",
  "",
  "`provider` limits discovery to one registered provider id or display name; omit it to list every provider.",
  "",
  "Each heading is `<provider id> (<display name>)`. Each line under it is a model id. To use one, pass the heading's provider id as `provider` and the listed id as `model`, with an optional `reasoning_effort` from that model's efforts. Keep provider, model, and effort as separate values; never join them into a `provider/model` string.",
].join("\n");

/** Build `pstack_models` for one LLM service. */
export function createPstackModelsTool(llm: LlmRuntime): ToolDefinition {
  return {
    name: TOOL_NAME,
    environment: "independent",
    description: TOOL_DESCRIPTION,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        provider: {
          type: "string",
          description: "A registered provider id or display name; omit for every provider.",
        },
      },
    },
    output: textOutput<CatalogueResult>(CATALOGUE_OUTPUT_SCHEMA, renderCatalogue),
    isConcurrencySafe: () => true,
    async execute(rawArgs, exec: ToolRunContext) {
      if (typeof rawArgs !== "object" || rawArgs === null || Array.isArray(rawArgs)) {
        throw new Error("pstack_models takes an object argument");
      }
      const provider = (rawArgs as Record<string, unknown>)["provider"];
      if (provider !== undefined && typeof provider !== "string") {
        throw new Error("provider must be a string when present");
      }
      return collectCatalogue(llm, provider, exec.signal);
    },
  };
}

export function apply(ctx: Context): void {
  ctx.tools.register(createPstackModelsTool(ctx.llm));
}
