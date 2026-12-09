/**
 * Role-file editing behind the settings page.
 *
 * A save changes or removes one logical role and preserves every other role and
 * the budget. The editor mutates the JSON document, validates concrete routes
 * against the live model catalogue before the first byte is written, and leaves
 * a rejected save's file unchanged.
 */

import { readFileSync } from "node:fs";

import type { LlmRuntime } from "@deepseek-ai/dsh-llm";

import { collectCatalogue, collectRouteCatalogue } from "../models/discovery.ts";
import type { CatalogueResult } from "../models/catalogue.ts";
import { lockConfigurationFile } from "../pstack/config-lock.ts";
import { describeError } from "../lib/errors.ts";
import { isBudgetRowBlocked, planBudget, type BudgetApplyRequest } from "./budget.ts";
import { ROLE_MANIFEST, findRole } from "./role-manifest.ts";
import { routesEqual, validateRoleRouteShape, type Route } from "./route.ts";
import {
  emptyRoleDocument,
  parseRoleConfiguration,
  parseRoleDocument,
  readRoleConfiguration,
  ROLE_FILE_VERSION,
  serializeRoleDocument,
  writeRoleDocument,
  type RoleConfiguration,
  type RoleFileDocument,
} from "./role-store.ts";
import {
  type BudgetApplyResult,
  type RoleFileSnapshot,
  type SaveRoleRequest,
  type SaveRoleResult,
} from "./role-wire.ts";

/** A catalogue stand-in for saves that never consult the model directory. */
const EMPTY_CATALOGUE = { providers: [], truncated: false } as const;

function refused(reason: string): Extract<SaveRoleResult, { ok: false }> {
  return { ok: false, reason };
}

/** Project one parsed file onto the manifest. */
export function snapshotFromConfiguration(config: RoleConfiguration): RoleFileSnapshot {
  const loaded = config.status === "loaded" ? config : undefined;
  return {
    path: config.path,
    status: config.status,
    ...(config.status === "unreadable" ? { reason: config.reason } : {}),
    ...(loaded?.budget === undefined ? {} : { budget: loaded.budget }),
    roles: ROLE_MANIFEST.map(({ key, shape }) => {
      const entry = loaded?.roles.get(key);
      return {
        key,
        shape,
        configured: entry !== undefined,
        routes: [...(entry?.routes ?? [])],
        issues: [...(entry?.issues ?? [])],
      };
    }),
    issues: loaded?.issues.map(({ message }) => ({ message })) ?? [],
    canSave: config.status !== "unreadable",
  };
}

/** Validate a save against the manifest and the live model catalogue. */
export function validateSaveRequest(
  request: SaveRoleRequest,
  catalogue: CatalogueResult,
): { ok: true; key: string; routes: readonly Route[] } | { ok: false; reason: string } {
  const spec = findRole(request.key);
  if (spec === undefined) return refused(`unknown pstack role ${JSON.stringify(request.key)}`);
  const shapeIssue = validateRoleRouteShape(spec, request.routes);
  if (shapeIssue !== undefined) return refused(shapeIssue);
  if (request.routes.length === 0) return { ok: true, key: spec.key, routes: [] };
  for (const route of request.routes) {
    if (route.kind === "inherit") continue;
    const { provider, model, effort } = route;
    const providerEntry = catalogue.providers.find((entry) => entry.provider === provider);
    if (providerEntry === undefined)
      return refused(`provider ${JSON.stringify(provider)} is not in the live model directory`);
    if (providerEntry.error !== undefined)
      return refused(
        `provider ${JSON.stringify(provider)} failed discovery: ${providerEntry.error}`,
      );
    const modelEntry = providerEntry.models.find((entry) => entry.id === model);
    if (modelEntry === undefined)
      return refused(
        `provider ${JSON.stringify(provider)} does not advertise ${JSON.stringify(model)}`,
      );
    const modelName = JSON.stringify(`${provider}/${model}`);
    if (modelEntry.error !== undefined)
      return refused(`model ${modelName} failed discovery: ${modelEntry.error}`);
    if (effort !== undefined && !modelEntry.efforts.includes(effort))
      return refused(`model ${modelName} does not advertise effort ${JSON.stringify(effort)}`);
  }
  return { ok: true, key: spec.key, routes: request.routes };
}

/** A parsed editable document plus the bytes it came from. */
type EditableRoleFile =
  | {
      readonly ok: true;
      readonly current: RoleConfiguration;
      readonly text: string;
      readonly document: RoleFileDocument;
    }
  | Extract<SaveRoleResult, { ok: false }>;

/** Read and parse the editable view, reporting the same refusals as a save. */
function readEditableRoleFile(path: string, replacingRole?: string): EditableRoleFile {
  const current = readRoleConfiguration(path);
  if (current.status === "unreadable")
    return refused(`the role file is unreadable: ${current.reason}`);
  if (current.status === "missing") {
    return { ok: true, current, text: "", document: emptyRoleDocument() };
  }
  try {
    const text = readFileSync(path, "utf8");
    return { ok: true, current, text, document: parseRoleDocument(text, replacingRole) };
  } catch (error) {
    return refused(`the role file could not be edited: ${describeError(error)}`);
  }
}

/** Save one role and return the reloaded snapshot. */
export async function saveRoleConfiguration(
  path: string,
  request: SaveRoleRequest,
  llm: LlmRuntime,
  signal: AbortSignal,
): Promise<SaveRoleResult> {
  const results = await saveRoleConfigurations(path, [request], llm, signal);
  return results[0]!;
}

/** Save rows in request order, with one discovery pass and a result for each row. */
export async function saveRoleConfigurations(
  path: string,
  requests: readonly SaveRoleRequest[],
  llm: LlmRuntime,
  signal: AbortSignal,
): Promise<SaveRoleResult[]> {
  signal.throwIfAborted();
  if (requests.length === 0) return [];
  const initial = readRoleConfiguration(path);
  if (initial.status === "unreadable") {
    return requests.map(() => refused(`the role file is unreadable: ${initial.reason}`));
  }

  let catalogue: CatalogueResult = EMPTY_CATALOGUE;
  let discoveryError: string | undefined;
  try {
    catalogue = await collectRouteCatalogue(
      llm,
      requests.flatMap((request) => request.routes.filter((route) => route.kind === "route")),
      signal,
    );
  } catch (error) {
    signal.throwIfAborted();
    discoveryError = `the model catalogue could not be loaded: ${describeError(error)}`;
  }
  signal.throwIfAborted();

  // All asynchronous discovery finishes before writing; each row reads the latest file.
  return requests.map((request) => {
    if (discoveryError !== undefined && request.routes.some((route) => route.kind === "route")) {
      return refused(discoveryError);
    }
    return saveRoleFromCatalogue(path, request, catalogue);
  });
}

function saveRoleFromCatalogue(
  path: string,
  request: SaveRoleRequest,
  catalogue: CatalogueResult,
): SaveRoleResult {
  const validation = validateSaveRequest(request, catalogue);
  if (!validation.ok) return validation;
  const key = validation.key;
  const nextRoutes = validation.routes;

  try {
    using _lock = lockConfigurationFile(path);
    const editable = readEditableRoleFile(path, key);
    if (!editable.ok) return editable;
    const current = editable.current;
    if (current.status === "missing" && nextRoutes.length === 0) {
      return { ok: true, snapshot: snapshotFromConfiguration(current) };
    }
    const { document } = editable;

    const roles = { ...document.roles };
    if (nextRoutes.length > 0) roles[key] = [...nextRoutes];
    return writeRoleUpdate(
      path,
      editable,
      { ...document, roles },
      "the role file could not be written: ",
    );
  } catch (error) {
    return refused(`the role file could not be written: ${describeError(error)}`);
  }
}

function writeRoleUpdate(
  path: string,
  { current, text }: Extract<EditableRoleFile, { ok: true }>,
  updated: RoleFileDocument,
  writeErrorPrefix = "",
): SaveRoleResult {
  const next = serializeRoleDocument(updated);
  if (current.status === "loaded" && next === text) {
    return { ok: true, snapshot: snapshotFromConfiguration(current) };
  }

  try {
    writeRoleDocument(path, updated);
  } catch (error) {
    return refused(writeErrorPrefix + describeError(error));
  }
  return { ok: true, snapshot: snapshotFromConfiguration(parseRoleConfiguration(next, path)) };
}

/** Apply one global budget target to the role file in a single atomic write. */
export async function saveBudgetConfiguration(
  path: string,
  request: BudgetApplyRequest,
  llm: LlmRuntime,
  signal: AbortSignal,
): Promise<BudgetApplyResult> {
  signal.throwIfAborted();
  const initial = readRoleConfiguration(path);
  if (initial.status === "unreadable") {
    return refused(`the role file is unreadable: ${initial.reason}`);
  }

  let catalogue: CatalogueResult;
  try {
    catalogue = await collectCatalogue(llm, undefined, signal);
  } catch (error) {
    signal.throwIfAborted();
    return refused(`the model catalogue could not be loaded: ${describeError(error)}`);
  }
  signal.throwIfAborted();

  try {
    using _lock = lockConfigurationFile(path);
    const editable = readEditableRoleFile(path);
    if (!editable.ok) return editable;
    const { current, document } = editable;
    const invalidRoutes =
      current.status === "loaded"
        ? current.issues.filter((issue) => issue.kind === "invalid-route")
        : [];
    if (invalidRoutes.length > 0) {
      return refused(
        `the role file has invalid entries: ${invalidRoutes.map((issue) => issue.message).join("; ")}`,
      );
    }

    const inputs = ROLE_MANIFEST.map((spec) => {
      const entry = current.status === "loaded" ? current.roles.get(spec.key) : undefined;
      return {
        key: spec.key,
        configured: entry !== undefined,
        routes: entry?.routes ?? [{ kind: "inherit" as const, alias: "inherit-parent" as const }],
        hasIssues: (entry?.issues.length ?? 0) > 0,
      };
    });
    const plan = planBudget(inputs, catalogue, request);
    const blocked = plan.rows.filter(isBudgetRowBlocked);
    if (blocked.length > 0)
      return refused(`the budget needs attention for: ${blocked.map((row) => row.key).join(", ")}`);

    const roles = { ...document.roles };
    for (const row of plan.rows) {
      if (row.status === "skipped" || routesEqual(row.routes, row.previous)) continue;
      for (const key of Object.keys(roles)) {
        if (findRole(key)?.key === row.key) delete roles[key];
      }
      if (row.routes.length > 0) roles[row.key] = [...row.routes];
    }
    return writeRoleUpdate(path, editable, {
      version: ROLE_FILE_VERSION,
      budget: plan.budget,
      roles,
    });
  } catch (error) {
    return refused(describeError(error));
  }
}
