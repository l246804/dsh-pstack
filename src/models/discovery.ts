import type {
  LlmModelInfo,
  LlmProviderInfo,
  LlmResolvedModelInfo,
  LlmRuntime,
} from "@deepseek-ai/dsh-llm";

import type { CatalogueResult, ModelEntry, ProviderEntry } from "./catalogue.ts";
import { describeError } from "../lib/errors.ts";

/** Collect the complete live catalogue used for discovery and route validation. */
export async function collectCatalogue(
  llm: LlmRuntime,
  providerFilter: string | undefined,
  signal: AbortSignal,
): Promise<CatalogueResult> {
  const registered = llm.listProviders();
  const providers =
    providerFilter === undefined
      ? registered
      : registered.filter(
          (provider) => provider.id === providerFilter || provider.name === providerFilter,
        );
  return {
    providers: await collectProviders(llm, providers, signal),
    truncated: false,
    ...(providerFilter === undefined ? {} : { providerFilter }),
  };
}

/** Discover only the concrete routes being saved, sharing each provider lookup. */
export async function collectRouteCatalogue(
  llm: LlmRuntime,
  routes: readonly { readonly provider: string; readonly model: string }[],
  signal: AbortSignal,
): Promise<CatalogueResult> {
  signal.throwIfAborted();
  const selected = new Map<string, Set<string>>();
  for (const route of routes) {
    const models = selected.get(route.provider) ?? new Set<string>();
    models.add(route.model);
    selected.set(route.provider, models);
  }
  if (selected.size === 0) return { providers: [], truncated: false };
  const providers = llm.listProviders().filter((provider) => selected.has(provider.id));
  return {
    providers: await collectProviders(llm, providers, signal, selected),
    truncated: false,
  };
}

async function collectProviders(
  llm: LlmRuntime,
  providers: readonly LlmProviderInfo[],
  signal: AbortSignal,
  selected?: ReadonlyMap<string, ReadonlySet<string>>,
): Promise<ProviderEntry[]> {
  const output: ProviderEntry[] = [];

  for (const provider of providers) {
    signal.throwIfAborted();
    let models: readonly LlmModelInfo[];
    try {
      models = await llm.listModels(provider.id);
    } catch (error) {
      if (signal.aborted) throw error;
      output.push({
        provider: provider.id,
        name: provider.name,
        models: [],
        error: describeError(error),
      });
      continue;
    }
    const entries: ModelEntry[] = [];
    for (const model of models) {
      if (selected !== undefined && !selected.get(provider.id)?.has(model.id)) continue;
      signal.throwIfAborted();
      try {
        const info: LlmResolvedModelInfo = await llm.resolveModelInfo(
          provider.id,
          model.id,
          signal,
        );
        entries.push(entryFor(provider.id, info));
      } catch (error) {
        if (signal.aborted) throw error;
        entries.push({
          provider: provider.id,
          id: model.id,
          efforts: [],
          error: describeError(error),
        });
      }
    }
    output.push({ provider: provider.id, name: provider.name, models: entries });
  }

  return output;
}

function entryFor(provider: string, info: LlmResolvedModelInfo): ModelEntry {
  return {
    provider,
    id: info.id,
    efforts: info.reasoning?.efforts.map((effort) => effort.id) ?? [],
    ...(info.reasoning?.defaultEffort === undefined
      ? {}
      : { defaultEffort: info.reasoning.defaultEffort }),
  };
}
