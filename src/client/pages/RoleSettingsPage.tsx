/** Role model configuration page for the pstack plugin dialog. */

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactElement,
  type Ref,
} from "react";
import { Tag, type TagTone } from "@deepseek-ai/dsh-client-ui-primitives/client";

import type { CatalogueResult } from "../../models/catalogue.ts";
import type { BudgetApplyRequest } from "../../roles/budget.ts";
import type {
  BudgetApplyResult,
  RoleFileSnapshot,
  RoleView,
  RouteView,
  SaveRoleRequest,
  SaveRoleResult,
} from "../../roles/role-wire.ts";
import { IconEraser, IconRefresh, IconSave, IconUndo } from "../components/icons.tsx";
import { BudgetDialog, budgetLabel } from "../components/BudgetDialog.tsx";
import { describeError } from "../../lib/errors.ts";
import { RoleCard } from "../components/RoleCard.tsx";
import { useDiscardConfirm } from "../components/DiscardConfirmation.tsx";
import {
  draftOf,
  inheritedRoutes,
  isClearDraft,
  isDirty,
  resetRoutes,
  type DraftMap,
  type RoleDraft,
} from "../roles/role-draft.ts";
import { routeIsIncomplete, routeIsInvalid } from "../roles/role-selectors.tsx";
import { showToast } from "../lib/toast.ts";
import { Notice, Loading, Button, IconButton, Spinner } from "../components/ui.tsx";
import type { PstackTranslations } from "../locales/index.ts";
import {
  resolveRoleSaveClose,
  type SettingsCloseHandle,
  type SettingsCloseOutcome,
} from "./settings-close.ts";

export interface RoleSettingsApi {
  status(): Promise<RoleFileSnapshot>;
  catalogue(signal?: AbortSignal): Promise<CatalogueResult>;
  save(request: SaveRoleRequest, signal?: AbortSignal): Promise<SaveRoleResult>;
  saveMany(requests: readonly SaveRoleRequest[], signal?: AbortSignal): Promise<SaveRoleResult[]>;
  budget(request: BudgetApplyRequest, signal?: AbortSignal): Promise<BudgetApplyResult>;
}

export function RoleSettingsView(props: {
  api: RoleSettingsApi;
  translations: PstackTranslations;
  ref: Ref<SettingsCloseHandle>;
}): ReactElement {
  const { api, translations, ref } = props;
  const t = translations.roles;
  const common = translations.common;
  const [snapshot, setSnapshot] = useState<RoleFileSnapshot | undefined>();
  const [catalogue, setCatalogue] = useState<CatalogueResult | undefined>();
  const [drafts, setDrafts] = useState<DraftMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [savingAll, setSavingAll] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const abortRef = useRef<AbortController | undefined>(undefined);
  const pendingSave = useRef<Promise<SettingsCloseOutcome> | undefined>(undefined);

  const discard = useDiscardConfirm(translations);

  useEffect(() => () => abortRef.current?.abort(), []);

  const applySnapshot = (next: RoleFileSnapshot): void => {
    setSnapshot(next);
    setDrafts(Object.fromEntries(next.roles.map((role) => [role.key, draftOf(role)])));
  };

  const load = async (): Promise<void> => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(undefined);
    try {
      const [nextSnapshot, nextCatalogue] = await Promise.all([
        api.status(),
        api.catalogue(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      applySnapshot(nextSnapshot);
      setCatalogue(nextCatalogue);
    } catch (reason) {
      if (controller.signal.aborted) return;
      const message = t("rolesLoadFailed", { message: describeError(reason) });
      if (snapshot === undefined) setError(message);
      else showToast({ tone: "error", text: message });
    } finally {
      if (abortRef.current === controller) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [api, t]);

  const draftFor = (role: RoleView) => drafts[role.key] ?? draftOf(role);
  const dirtyRoles = snapshot?.roles.filter((role) => isDirty(draftFor(role), role)) ?? [];
  const dirtyFlag = dirtyRoles.length > 0;
  useImperativeHandle(ref, () => ({
    prepareToClose: () => pendingSave.current ?? (dirtyFlag ? "discard" : "close"),
  }));

  if (loading && snapshot === undefined) {
    return <Loading>{t("rolesLoading")}</Loading>;
  }
  if (snapshot === undefined) {
    return (
      <Notice tone="error">
        <span>{error}</span>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {common("retry")}
        </Button>
      </Notice>
    );
  }

  const dirtyCount = dirtyRoles.length;
  const anyBusy = Object.values(drafts).some((draft) => draft.busy);
  const controlsBusy = savingAll || anyBusy || loading;
  const editingDisabled = !snapshot.canSave || controlsBusy;
  const routeProblem = dirtyRoles.some(({ key }) =>
    drafts[key]?.routes.some(
      (route) => routeIsIncomplete(route) || routeIsInvalid(route, catalogue),
    ),
  );
  const canClearAll = snapshot.roles.some((role) => {
    const draft = draftFor(role);
    return !draft.cleared && (role.configured || isDirty(draft, role));
  });
  const fileStatus = statusPresentation(snapshot, t);

  const editRole = (key: string, edit: (draft: RoleDraft) => RoleDraft): void => {
    setDrafts((current) => {
      const draft = current[key];
      return draft === undefined ? current : { ...current, [key]: edit(draft) };
    });
  };
  const editAll = (edit: (draft: RoleDraft, role: RoleView) => RoleDraft): void => {
    setDrafts((current) =>
      Object.fromEntries(
        snapshot.roles.map((role) => [role.key, edit(current[role.key] ?? draftOf(role), role)]),
      ),
    );
  };
  const updateRoutes = (key: string, routes: RouteView[]): void =>
    editRole(key, (draft) => ({ ...draft, routes, cleared: false, message: undefined }));
  const resetAll = (): void => editAll(resetDraft);
  const clearAll = (): void => editAll((draft, role) => clearDraft(draft, role.configured));

  const saveRoles = async (keys: readonly string[]): Promise<{ saved: number; failed: number }> => {
    const requests = keys.map((key): SaveRoleRequest => {
      const role = snapshot.roles.find((entry) => entry.key === key)!;
      const draft = draftFor(role);
      return { key, routes: isClearDraft(draft, role) ? [] : draft.routes };
    });
    setDrafts((current) => {
      const next = { ...current };
      for (const key of keys) next[key] = { ...current[key]!, busy: true, message: undefined };
      return next;
    });
    let results: SaveRoleResult[];
    try {
      results =
        requests.length === 1
          ? [await api.save(requests[0]!, abortRef.current?.signal)]
          : await api.saveMany(requests, abortRef.current?.signal);
    } catch (reason) {
      results = requests.map(() => ({ ok: false, reason: describeError(reason) }));
    }
    let saved = 0;
    results.forEach((result, index) => {
      const key = keys[index]!;
      if (result.ok) {
        saved += 1;
        setSnapshot(result.snapshot);
      }
      setDrafts((current) => {
        const draft = current[key]!;
        if (!result.ok) {
          return {
            ...current,
            [key]: {
              ...draft,
              busy: false,
              message: { tone: "error", text: t("saveRejected", { reason: result.reason }) },
            },
          };
        }
        const role = result.snapshot.roles.find((entry) => entry.key === key)!;
        return {
          ...current,
          [key]: { ...draftOf(role), message: { tone: "success", text: common("saved") } },
        };
      });
    });
    return { saved, failed: results.length - saved };
  };

  const startSave = (keys: readonly string[]): Promise<{ saved: number; failed: number }> => {
    const remainingDrafts = dirtyRoles.some(({ key }) => !keys.includes(key));
    const saving = saveRoles(keys);
    pendingSave.current = saving.then(({ failed }) => {
      pendingSave.current = undefined;
      return resolveRoleSaveClose({ failed, remainingDrafts });
    });
    return saving;
  };

  const saveAll = async (): Promise<void> => {
    if (!dirtyFlag || savingAll || anyBusy || routeProblem) return;
    setSavingAll(true);
    const { saved, failed } = await startSave(dirtyRoles.map((role) => role.key));
    setSavingAll(false);
    showToast(
      failed === 0
        ? { tone: "success", text: t("saveAllDone", { count: saved }) }
        : { tone: "error", text: t("saveAllPartial", { count: saved, failed }) },
    );
  };

  const openBudget = (): void => {
    if (dirtyFlag) {
      discard.request(() => {
        resetAll();
        setBudgetOpen(true);
      });
      return;
    }
    setBudgetOpen(true);
  };

  const onBudgetApplied = (next: RoleFileSnapshot): void => {
    applySnapshot(next);
    setBudgetOpen(false);
    showToast({
      tone: "success",
      text: t("budgetDone", { budget: budgetLabel(next.budget, t) }),
    });
  };

  return (
    <section className="pstack-section">
      <header className="pstack-section-head">
        <div className="pstack-row pstack-copy pstack-file-meta">
          <Tag tone={fileStatus.tone}>{fileStatus.label}</Tag>
          <code className="pstack-file-path" title={snapshot.path}>
            {snapshot.path}
          </code>
        </div>
        <div className="pstack-actions">
          <Button
            variant="outline"
            size="sm"
            className="pstack-danger"
            icon={<IconEraser size={13} />}
            disabled={!canClearAll || editingDisabled}
            onClick={clearAll}
          >
            {t("clearAll")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<IconUndo size={13} />}
            disabled={!dirtyFlag || controlsBusy}
            onClick={resetAll}
          >
            {t("resetAll")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={savingAll ? <Spinner size={13} /> : <IconSave size={13} />}
            disabled={!dirtyFlag || editingDisabled || routeProblem}
            onClick={() => void saveAll()}
          >
            {savingAll
              ? t("savingAll")
              : dirtyCount > 0
                ? t("saveAllCount", { count: dirtyCount })
                : t("saveAll")}
          </Button>
          <IconButton
            label={common("refresh")}
            disabled={controlsBusy}
            onClick={() => {
              if (dirtyFlag) {
                discard.request(() => void load());
                return;
              }
              void load();
            }}
          >
            {loading ? <Spinner size={14} /> : <IconRefresh size={14} />}
          </IconButton>
        </div>
      </header>
      <div className="pstack-section-head pstack-budget-bar">
        <div className="pstack-stack">
          <span className="pstack-caption">{t("budgetTitle")}</span>
          <span>{t("budgetCurrent", { budget: budgetLabel(snapshot.budget, t) })}</span>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={editingDisabled || catalogue === undefined}
          onClick={openBudget}
        >
          {t("budgetAdjust")}
        </Button>
      </div>
      <Notice>{t("effortBaselineHint")}</Notice>
      {budgetOpen && catalogue !== undefined ? (
        <BudgetDialog
          snapshot={snapshot}
          catalogue={catalogue}
          translations={translations}
          onApply={(request, signal) => api.budget(request, signal)}
          onApplied={onBudgetApplied}
          onClose={() => setBudgetOpen(false)}
          signal={abortRef.current?.signal}
        />
      ) : null}
      {snapshot.reason === undefined ? null : (
        <Notice tone="error">{t("unreadable", { reason: snapshot.reason })}</Notice>
      )}
      {snapshot.status === "missing" ? <Notice>{t("fileMissingHint")}</Notice> : null}
      {snapshot.issues.length === 0 ? null : (
        <Notice tone="error">
          <ul className="pstack-issues">
            {snapshot.issues.map((issue, index) => (
              <li key={index}>{issue.message}</li>
            ))}
          </ul>
        </Notice>
      )}
      <div className="pstack-stack">
        {snapshot.roles.map((role) => (
          <RoleCard
            key={role.key}
            role={role}
            draft={draftFor(role)}
            catalogue={catalogue}
            translations={translations}
            disabled={editingDisabled}
            onRoutesChange={(routes) => updateRoutes(role.key, routes)}
            onClear={() => editRole(role.key, (draft) => clearDraft(draft, role.configured))}
            onSave={() => void startSave([role.key])}
            onReset={() => editRole(role.key, resetDraft)}
          />
        ))}
      </div>
      {discard.dialog}
    </section>
  );
}

function resetDraft(draft: RoleDraft): RoleDraft {
  return { ...draft, routes: resetRoutes(draft), cleared: false, message: undefined, busy: false };
}

function clearDraft(draft: RoleDraft, configured: boolean): RoleDraft {
  return {
    ...draft,
    routes: inheritedRoutes(),
    cleared: configured,
    message: undefined,
    busy: false,
  };
}

function statusPresentation(
  snapshot: RoleFileSnapshot,
  t: PstackTranslations["roles"],
): { label: string; tone: TagTone } {
  if (snapshot.status === "unreadable") {
    return { label: t("statusUnreadable"), tone: "danger" };
  }
  if (snapshot.status === "missing") return { label: t("statusMissing"), tone: "warning" };
  return { label: t("statusLoaded"), tone: "success" };
}
