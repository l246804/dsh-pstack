/** Nested budget modal for the role settings page: preview a plan and apply it to the role file. */

import { useCallback, useMemo, useState, type ReactElement } from "react";
import { Modal, Tag, type TagTone } from "@deepseek-ai/dsh-client-ui-primitives/client";

import type { CatalogueResult } from "../../models.ts";
import {
  BUDGET_TIERS,
  BudgetPlanError,
  budgetTierFromLabel,
  budgetValueFor,
  isBudgetRowBlocked,
  planBudget,
  type BudgetApplyRequest,
  type BudgetRolePlan,
  type BudgetTier,
} from "../../roles/budget.ts";
import type { BudgetApplyResult, RoleFileSnapshot } from "../../roles/role-wire.ts";
import { routesEqual, type Route } from "../../roles/route.ts";
import { messageOf } from "../lib/message.ts";
import { roleLabel } from "../roles/role-copy.ts";
import { providerIsUsable, providerIssue, providerLabel } from "../roles/role-selectors.ts";
import { Notice, SelectField, Button, Spinner } from "./ui.tsx";
import { IconCheckCircle } from "./icons.tsx";
import type { PstackTranslations, RolesKey } from "../locales/index.ts";

export interface BudgetDialogProps {
  readonly snapshot: RoleFileSnapshot;
  readonly catalogue: CatalogueResult;
  readonly translations: PstackTranslations;
  readonly onApply: (
    request: BudgetApplyRequest,
    signal?: AbortSignal,
  ) => Promise<BudgetApplyResult>;
  readonly onApplied: (snapshot: RoleFileSnapshot) => void;
  readonly onClose: () => void;
  readonly signal?: AbortSignal;
}

/** Optional tier labels, keyed by the raw tier; an unknown tier falls back to its name. */
const TIER_LABEL: Partial<Record<string, RolesKey>> = {
  large: "budgetTierLarge",
  medium: "budgetTierMedium",
  small: "budgetTierSmall",
};

function isBudgetScope(value: string): value is "concrete" | "unconfigured" {
  return value === "concrete" || value === "unconfigured";
}

function isBudgetTier(value: string): value is BudgetTier {
  return (BUDGET_TIERS as readonly string[]).includes(value);
}

function tierLabel(tier: string, t: PstackTranslations["roles"]): string {
  const key = TIER_LABEL[tier];
  return key === undefined ? tier : t(key);
}

export function BudgetDialog(props: BudgetDialogProps): ReactElement | null {
  const { snapshot, catalogue, translations, onApply, onApplied, onClose, signal } = props;
  const t = translations.roles;
  const providers = catalogue.providers;
  const usableProviders = providers.filter(providerIsUsable);
  const initialProvider = usableProviders[0];
  const [scope, setScope] = useState<"concrete" | "unconfigured">("concrete");
  const [tier, setTier] = useState<BudgetTier>(
    () => budgetTierFromLabel(snapshot.budget) ?? "large",
  );
  const [providerId, setProviderId] = useState(initialProvider?.provider ?? "");
  const activeProvider =
    usableProviders.find((provider) => provider.provider === providerId) ?? initialProvider;
  const models = activeProvider?.models.filter((model) => model.error === undefined) ?? [];
  const [modelId, setModelId] = useState(models[0]?.id ?? "");
  const activeModel = models.find((model) => model.id === modelId) ?? models[0];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const requestClose = useCallback((): void => {
    if (!busy) onClose();
  }, [busy, onClose]);

  const request: BudgetApplyRequest = {
    tier,
    scope,
    ...(scope === "unconfigured" && activeProvider !== undefined && activeModel !== undefined
      ? { defaultModel: { provider: activeProvider.provider, model: activeModel.id } }
      : {}),
  };

  const plan = useMemo(() => {
    try {
      return {
        plan: planBudget(
          snapshot.roles.map((role) => ({
            key: role.key,
            configured: role.configured,
            routes: role.routes,
            hasIssues: role.issues.length > 0,
          })),
          catalogue,
          request,
        ),
        error: undefined,
      };
    } catch (reason) {
      return { plan: undefined, error: budgetPlanErrorText(reason, t) };
    }
  }, [
    snapshot.roles,
    catalogue,
    request.tier,
    request.scope,
    request.defaultModel?.provider,
    request.defaultModel?.model,
  ]);

  const visibleRows = plan.plan?.rows.filter((row) => row.status !== "skipped") ?? [];
  const blocked = plan.plan?.rows.some(isBudgetRowBlocked) ?? false;
  const routeChanged =
    plan.plan?.rows.some(
      (row) => row.status !== "skipped" && !routesEqual(row.routes, row.previous),
    ) ?? false;
  const budgetChanged =
    plan.plan !== undefined && snapshot.budget !== budgetValueFor(plan.plan.tier);
  const canApply = plan.error === undefined && !blocked && (routeChanged || budgetChanged) && !busy;

  const apply = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      const result = await onApply(request, signal);
      if (result.ok) onApplied(result.snapshot);
      else setError(t("budgetFailed", { reason: result.reason }));
    } catch (reason) {
      setError(t("budgetFailed", { reason: messageOf(reason) }));
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined") return null;
  return (
    <Modal
      open
      title={t("budgetTitle")}
      description={t("budgetCurrent", { budget: budgetLabel(snapshot.budget, t) })}
      closeLabel={translations.common("close")}
      onClose={requestClose}
      className="pstack-budget-panel"
      contentClassName="pstack-modal-content"
    >
      <div className="pstack-section pstack-fill">
        <div className="pstack-grid pstack-budget-controls">
          <SelectField
            label={t("budgetScope")}
            value={scope}
            disabled={busy}
            onChange={(value) => {
              if (isBudgetScope(value)) setScope(value);
            }}
            items={[
              { id: "concrete", label: t("budgetScopeConcrete") },
              { id: "unconfigured", label: t("budgetScopeUnconfigured") },
            ]}
          />
          <SelectField
            label={t("budgetTier")}
            value={tier}
            disabled={busy}
            onChange={(value) => {
              if (isBudgetTier(value)) setTier(value);
            }}
            items={BUDGET_TIERS.map((value) => ({ id: value, label: tierLabel(value, t) }))}
          />
          <Button
            variant="primary"
            icon={busy ? <Spinner size={13} /> : <IconCheckCircle size={13} />}
            disabled={!canApply}
            onClick={() => void apply()}
          >
            {busy ? t("budgetApplying") : t("budgetApply")}
          </Button>
          {scope === "unconfigured" ? (
            <>
              <SelectField
                label={t("budgetProvider")}
                value={activeProvider?.provider ?? ""}
                disabled={busy || usableProviders.length === 0}
                onChange={(value) => {
                  const next = usableProviders.find((provider) => provider.provider === value);
                  setProviderId(next?.provider ?? "");
                  setModelId(next?.models.find((model) => model.error === undefined)?.id ?? "");
                }}
                items={[
                  ...(usableProviders.length === 0
                    ? [{ id: "", label: t("budgetNoProvider") }]
                    : []),
                  ...providers.map((provider) => {
                    const issue = providerIssue(provider);
                    return {
                      id: provider.provider,
                      disabled: issue !== undefined,
                      label: (
                        <span title={provider.error}>
                          {providerLabel(providers, provider.provider)}
                          {issue === undefined
                            ? null
                            : ` (${t(issue === "unavailable" ? "providerUnavailable" : "noModels")})`}
                        </span>
                      ),
                    };
                  }),
                ]}
              />
              <SelectField
                label={t("budgetModel")}
                value={activeModel?.id ?? ""}
                disabled={busy || models.length === 0}
                onChange={setModelId}
                items={[
                  ...(models.length === 0 ? [{ id: "", label: t("noModels") }] : []),
                  ...models.map((model) => ({ id: model.id, label: model.id })),
                ]}
              />
            </>
          ) : null}
        </div>
        {plan.error === undefined ? null : <Notice tone="error">{plan.error}</Notice>}
        <div className="pstack-stack pstack-scroll">
          {visibleRows.length === 0 ? null : (
            <>
              <h5 className="pstack-heading">{t("budgetPreview")}</h5>
              {visibleRows.map((row) => (
                <article
                  className="pstack-card pstack-stack"
                  data-status={row.status}
                  key={row.key}
                >
                  <header className="pstack-section-head">
                    <span className="pstack-heading">{roleLabel(row.key, t)}</span>
                    <Tag tone={statusTone(row.status)}>{statusText(row, t)}</Tag>
                  </header>
                  <div className="pstack-grid">
                    {[
                      { label: t("budgetCurrentRoute"), routes: row.previous },
                      { label: t("budgetTargetRoute"), routes: row.routes },
                    ].map(({ label, routes }) => (
                      <div className="pstack-stack" key={label}>
                        <span className="pstack-caption">{label}</span>
                        <div className="pstack-row">{routeTokens(routes, t)}</div>
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </>
          )}
          {error === undefined ? null : <Notice tone="error">{error}</Notice>}
        </div>
      </div>
    </Modal>
  );
}

export function budgetLabel(raw: string | undefined, t: PstackTranslations["roles"]): string {
  const tier = budgetTierFromLabel(raw);
  if (tier === undefined) return raw ?? t("budgetUnset");
  return tierLabel(tier, t);
}

function budgetPlanErrorText(reason: unknown, t: PstackTranslations["roles"]): string {
  if (reason instanceof BudgetPlanError) {
    switch (reason.code) {
      case "no-default-model":
        return t("budgetNoProvider");
      case "provider-not-found":
      case "provider-discovery":
        return t("budgetErrorProvider", { provider: reason.detail ?? "" });
      case "model-not-found":
      case "model-discovery":
        return t("budgetErrorModel", { model: reason.detail ?? "" });
    }
  }
  return messageOf(reason);
}

/** Display-only join for a route chip; the structured value is never re-parsed. */
function formatRoute(route: Route): string {
  if (route.kind === "inherit") return route.alias;
  return route.effort === undefined
    ? `${route.provider}/${route.model}`
    : `${route.provider}/${route.model} [${route.effort}]`;
}

function routeTokens(routes: readonly Route[], t: PstackTranslations["roles"]): ReactElement[] {
  const list =
    routes.length === 0 ? [{ kind: "inherit" as const, alias: "inherit-parent" as const }] : routes;
  return list.map((route, index) => (
    <Tag tone="neutral" className="pstack-wrap" key={`${index}-${formatRoute(route)}`}>
      <code>
        {route.kind === "inherit"
          ? route.alias === "auto"
            ? t("auto")
            : t("inheritParent")
          : formatRoute(route)}
      </code>
    </Tag>
  ));
}

function statusTone(status: BudgetRolePlan["status"]): TagTone {
  switch (status) {
    case "changed":
      return "info";
    case "unchanged":
      return "success";
    case "fallback":
    case "unsupported":
      return "warning";
    case "needs-choice":
    case "custom":
      return "danger";
    case "skipped":
      return "neutral";
  }
}

function statusText(row: BudgetRolePlan, t: PstackTranslations["roles"]): string {
  switch (row.status) {
    case "changed":
      return t("budgetStatusChanged");
    case "unchanged":
      return t("budgetStatusUnchanged");
    case "fallback":
      return t("budgetStatusFallback", {
        effort: row.detail?.kind === "fallback" ? row.detail.effort : "",
      });
    case "needs-choice":
      return t("budgetStatusNeedsChoice");
    case "custom":
      return row.detail?.kind === "missing-model"
        ? t("budgetStatusMissingModel", {
            model: `${row.detail.provider}/${row.detail.model}`,
          })
        : t("budgetStatusCustom");
    case "unsupported":
      return t("budgetStatusUnsupported");
    case "skipped":
      return t("budgetStatusSkipped");
  }
}
