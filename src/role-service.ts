/** Host role configuration service for the pstack settings page. */

import type { Context } from "@deepseek-ai/cordis";
import type { LlmRuntime } from "@deepseek-ai/dsh-llm";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import type {} from "@deepseek-ai/dsh-typert-registry";

import { collectCatalogue } from "./models/discovery.ts";
import type { CatalogueResult } from "./models/catalogue.ts";
import { pstackHomePaths } from "./pstack/home.ts";
import type { BudgetApplyRequest } from "./roles/budget.ts";
import { readRoleConfiguration } from "./roles/role-store.ts";
import {
  saveBudgetConfiguration,
  saveRoleConfiguration,
  saveRoleConfigurations,
  snapshotFromConfiguration,
} from "./roles/role-editor.ts";
import { ROLES_SERVICE } from "./roles/role-remote.ts";
import type {
  BudgetApplyResult,
  RoleFileSnapshot,
  SaveRoleRequest,
  SaveRoleResult,
} from "./roles/role-wire.ts";

const IDLE_SIGNAL = new AbortController().signal;

/** Read and write `$DSH_HOME/pstack/models.json` for the Web settings page. */
export class PstackRolesService extends TypertRemoteService {
  static inject = ["llm", "typert", "pstackHome"];

  constructor(ctx: Context) {
    super(ctx, ROLES_SERVICE);
  }

  /** Current path, status, values, and per-role issues. */
  status(): RoleFileSnapshot {
    return snapshotFromConfiguration(readRoleConfiguration(roleFilePath()));
  }

  /** The live model directory used by the page's selectors. */
  async catalogue(signal: AbortSignal = IDLE_SIGNAL): Promise<CatalogueResult> {
    return collectCatalogue(this.llm, undefined, signal);
  }

  /** Validate and save one role, then return the reloaded snapshot. */
  async save(request: SaveRoleRequest, signal: AbortSignal = IDLE_SIGNAL): Promise<SaveRoleResult> {
    signal.throwIfAborted();
    return saveRoleConfiguration(roleFilePath(), request, this.llm, signal);
  }

  /** Save a batch with shared route discovery and per-row outcomes. */
  async saveMany(
    requests: readonly SaveRoleRequest[],
    signal: AbortSignal = IDLE_SIGNAL,
  ): Promise<SaveRoleResult[]> {
    signal.throwIfAborted();
    return saveRoleConfigurations(roleFilePath(), requests, this.llm, signal);
  }

  /** Apply a global budget target and return the reloaded snapshot. */
  async budget(
    request: BudgetApplyRequest,
    signal: AbortSignal = IDLE_SIGNAL,
  ): Promise<BudgetApplyResult> {
    signal.throwIfAborted();
    return saveBudgetConfiguration(roleFilePath(), request, this.llm, signal);
  }

  private get llm(): LlmRuntime {
    return this.ctx.llm;
  }
}

function roleFilePath(): string {
  return pstackHomePaths().models;
}

export default PstackRolesService;
