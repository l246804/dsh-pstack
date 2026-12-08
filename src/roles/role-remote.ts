import type { RemoteResult } from "@deepseek-ai/dsh-typert-protocol";

import type { CatalogueResult } from "../models/catalogue.ts";
import {
  REMOTE_PACKAGE,
  codec,
  directMethods,
  parameter,
  remoteInfo,
} from "../lib/typert-method.ts";
import { type BudgetApplyRequest, parseBudgetApplyRequest } from "./budget.ts";
import {
  parseBudgetApplyResult,
  parseCatalogueResult,
  parseRoleFileSnapshot,
  parseSaveRoleRequest,
  parseSaveRoleRequests,
  parseSaveRoleResult,
  parseSaveRoleResults,
  type BudgetApplyResult,
  type RoleFileSnapshot,
  type SaveRoleRequest,
  type SaveRoleResult,
} from "./role-wire.ts";

/** npm package owning these methods. */
export { REMOTE_PACKAGE };

/** Cordis service key and wire namespace. */
export const ROLES_SERVICE = "pstackRoles";

/** Typed Client face installed by `$mount()`. */
export interface PstackRolesNamespace {
  readonly pstackRoles: {
    status(): Promise<RemoteResult<RoleFileSnapshot>>;
    catalogue(signal?: AbortSignal): Promise<RemoteResult<CatalogueResult>>;
    save(request: SaveRoleRequest, signal?: AbortSignal): Promise<RemoteResult<SaveRoleResult>>;
    saveMany(
      requests: readonly SaveRoleRequest[],
      signal?: AbortSignal,
    ): Promise<RemoteResult<SaveRoleResult[]>>;
    budget(
      request: BudgetApplyRequest,
      signal?: AbortSignal,
    ): Promise<RemoteResult<BudgetApplyResult>>;
  };
}

const method = directMethods(ROLES_SERVICE);
/** Mountable contribution shared by Host registration and Client `$mount`. */
export const pstackRolesRemote = remoteInfo([
  method("status", codec("PstackRoleFileSnapshot", parseRoleFileSnapshot)),
  method("catalogue", codec("PstackRoleCatalogue", parseCatalogueResult), [], true),
  method(
    "save",
    codec("PstackSaveRoleResult", parseSaveRoleResult),
    [parameter("request", "PstackSaveRoleRequest", parseSaveRoleRequest)],
    true,
  ),
  method(
    "saveMany",
    codec("PstackSaveRoleResults", parseSaveRoleResults),
    [parameter("requests", "PstackSaveRoleRequests", parseSaveRoleRequests)],
    true,
  ),
  method(
    "budget",
    codec("PstackBudgetApplyResult", parseBudgetApplyResult),
    [parameter("request", "PstackBudgetApplyRequest", parseBudgetApplyRequest)],
    true,
  ),
]);
