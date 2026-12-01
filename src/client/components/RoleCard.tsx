/** One role card and its route rows in the role settings page. */

import type { ReactElement } from "react";
import { Tag, type TagTone } from "@deepseek-ai/dsh-client-ui-primitives/client";

import type { CatalogueResult } from "../../models.ts";
import type { RoleView, RouteView } from "../../roles/role-wire.ts";
import { IconEraser, IconPlus, IconRoute, IconSave, IconTrash, IconUndo } from "./icons.tsx";
import { roleDescription, roleLabel } from "../roles/role-copy.ts";
import { isClearDraft, isDirty, type RoleDraft } from "../roles/role-draft.ts";
import {
  effortChoices,
  modelChoices,
  providerIssue,
  providerLabel,
  routeIsIncomplete,
  routeIsInvalid,
} from "../roles/role-selectors.ts";
import { Notice, SelectField, Button, IconButton, Spinner } from "./ui.tsx";
import type { PstackTranslations } from "../locales/index.ts";

export function RoleCard(props: {
  role: RoleView;
  draft: RoleDraft;
  catalogue: CatalogueResult | undefined;
  translations: PstackTranslations;
  disabled: boolean;
  onRoutesChange: (routes: RouteView[]) => void;
  onClear: () => void;
  onSave: () => void;
  onReset: () => void;
}): ReactElement {
  const {
    role,
    draft,
    catalogue,
    translations,
    disabled,
    onRoutesChange,
    onClear,
    onSave,
    onReset,
  } = props;
  const t = translations.roles;
  const common = translations.common;
  const name = roleLabel(role.key, t);
  const description = roleDescription(role.key, t);
  const dirty = isDirty(draft, role);
  const controlsDisabled = disabled || draft.busy;
  const incomplete = draft.routes.some(routeIsIncomplete);
  const invalid = draft.routes.some((route) => routeIsInvalid(route, catalogue));
  const routeProblem = incomplete || invalid;
  const clearing = isClearDraft(draft, role);
  const canClearRole = !clearing && (role.configured || dirty);
  const status: { tone: TagTone; label: string } =
    role.issues.length > 0
      ? { tone: "danger", label: t("roleInvalid") }
      : routeProblem
        ? { tone: "danger", label: t("routeInvalid") }
        : role.configured
          ? { tone: "success", label: t("roleConfigured") }
          : { tone: "neutral", label: t("roleMissing") };
  return (
    <section className="pstack-card pstack-section" data-dirty={dirty ? "true" : undefined}>
      <header className="pstack-row">
        <span className="pstack-icon">
          <IconRoute size={20} />
        </span>
        <div className="pstack-copy">
          <div className="pstack-row">
            <h4 className="pstack-heading">{name}</h4>
            <Tag tone="neutral">
              <code>{role.key}</code>
            </Tag>
            <Tag tone="neutral">
              <span title={role.shape === "single" ? t("singleRouteHint") : undefined}>
                {role.shape === "single" ? t("singleRoute") : t("listRoute")}
              </span>
            </Tag>
          </div>
          {description === "" ? null : <p className="pstack-description">{description}</p>}
        </div>
        <Tag tone={status.tone}>{status.label}</Tag>
      </header>
      {role.issues.length === 0 ? null : (
        <Notice tone="error">
          <ul className="pstack-issues">
            {role.issues.map((issue, index) => (
              <li key={index}>{issue}</li>
            ))}
          </ul>
        </Notice>
      )}
      {routeProblem ? (
        <Notice tone="error">
          {incomplete ? t("routeIncompleteHint") : t("routeInvalidHint")}
        </Notice>
      ) : null}
      <div className="pstack-stack">
        {draft.routes.map((route, index) => (
          <RouteRow
            key={`${role.key}-${index}`}
            roleName={name}
            route={route}
            catalogue={catalogue}
            disabled={controlsDisabled}
            canRemove={role.shape === "list" && draft.routes.length > 1}
            onChange={(next) =>
              onRoutesChange(
                draft.routes.map((item, position) => (position === index ? next : item)),
              )
            }
            onRemove={() =>
              onRoutesChange(draft.routes.filter((_item, position) => position !== index))
            }
            translations={translations}
          />
        ))}
        {clearing ? <p className="pstack-description">{t("clearHint")}</p> : null}
      </div>
      <footer className="pstack-row">
        {role.shape === "list" ? (
          <Button
            variant="outline"
            size="sm"
            icon={<IconPlus size={13} />}
            disabled={controlsDisabled}
            onClick={() =>
              onRoutesChange([...draft.routes, { kind: "inherit", alias: "inherit-parent" }])
            }
          >
            {t("addRoute")}
          </Button>
        ) : null}
        <div className="pstack-actions">
          {draft.message === undefined ? (
            dirty ? (
              <Tag tone="warning">{t("unsavedChanges")}</Tag>
            ) : null
          ) : (
            <Tag
              tone={draft.message.tone === "error" ? "danger" : "success"}
              className="pstack-wrap"
            >
              {draft.message.text}
            </Tag>
          )}
          <Button
            variant="outline"
            size="sm"
            className="pstack-danger"
            icon={<IconEraser size={13} />}
            disabled={controlsDisabled || !canClearRole}
            onClick={onClear}
          >
            {t("clearRole")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<IconUndo size={13} />}
            disabled={controlsDisabled || !dirty}
            onClick={onReset}
          >
            {t("resetRole")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={draft.busy ? <Spinner size={13} /> : <IconSave size={13} />}
            disabled={controlsDisabled || !dirty || incomplete || invalid}
            onClick={onSave}
          >
            {draft.busy ? common("saving") : common("save")}
          </Button>
        </div>
      </footer>
    </section>
  );
}

function RouteRow(props: {
  roleName: string;
  route: RouteView;
  catalogue: CatalogueResult | undefined;
  disabled: boolean;
  canRemove: boolean;
  onChange: (route: RouteView) => void;
  onRemove: () => void;
  translations: PstackTranslations;
}): ReactElement {
  const { roleName, route, catalogue, disabled, canRemove, onChange, onRemove, translations } =
    props;
  const t = translations.roles;
  const providerValue = route.kind === "inherit" ? `__inherit__:${route.alias}` : route.provider;
  const providers = catalogue?.providers ?? [];
  const models = route.kind === "route" ? modelChoices(catalogue, route.provider) : [];
  const efforts =
    route.kind === "route" ? effortChoices(catalogue, route.provider, route.model) : [];
  const effortOptions =
    route.kind === "route" && route.effort !== undefined && !efforts.includes(route.effort)
      ? [route.effort, ...efforts]
      : efforts;
  return (
    <div className="pstack-route-row" data-kind={route.kind} data-removable={canRemove}>
      <SelectField
        label={t("provider")}
        aria-label={`${roleName} ${t("provider")}`}
        value={providerValue}
        disabled={disabled}
        onChange={(value) => {
          if (value === "__inherit__:inherit-parent" || value === "__inherit__:auto") {
            onChange({
              kind: "inherit",
              alias: value.endsWith("auto") ? "auto" : "inherit-parent",
            });
            return;
          }
          const model = modelChoices(catalogue, value).find((entry) => entry.error === undefined);
          onChange({
            kind: "route",
            provider: value,
            model: model?.id ?? "",
            ...(model?.defaultEffort === undefined ? {} : { effort: model.defaultEffort }),
          });
        }}
        items={[
          { id: "__inherit__:inherit-parent", label: t("inheritParent") },
          { id: "__inherit__:auto", label: t("auto") },
          ...(route.kind === "route" &&
          route.provider !== "" &&
          providers.every((provider) => provider.provider !== route.provider)
            ? [{ id: route.provider, label: route.provider }]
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
      {route.kind === "route" ? (
        <>
          <SelectField
            label={t("model")}
            aria-label={`${roleName} ${t("model")}`}
            value={route.model}
            disabled={disabled}
            onChange={(value) => {
              const model = models.find((entry) => entry.id === value);
              onChange({
                kind: "route",
                provider: route.provider,
                model: value,
                ...(model?.defaultEffort === undefined ? {} : { effort: model.defaultEffort }),
              });
            }}
            items={[
              ...(models.length === 0 ? [{ id: "", label: t("noModels"), disabled: true }] : []),
              ...(route.model !== "" && models.every((model) => model.id !== route.model)
                ? [{ id: route.model, label: route.model }]
                : []),
              ...models.map((model) => ({
                id: model.id,
                label: model.id,
                disabled: model.error !== undefined,
              })),
            ]}
          />
          <SelectField
            label={t("effort")}
            aria-label={`${roleName} ${t("effort")}`}
            value={route.effort ?? ""}
            disabled={disabled}
            onChange={(effort) => {
              onChange({
                kind: "route",
                provider: route.provider,
                model: route.model,
                ...(effort === "" ? {} : { effort }),
              });
            }}
            items={[
              { id: "", label: t("effortUnset") },
              ...effortOptions.map((effort) => ({ id: effort, label: effort })),
            ]}
          />
        </>
      ) : null}
      {canRemove ? (
        <IconButton
          size="md"
          className="pstack-danger"
          label={`${t("removeRoute")} ${roleName}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <IconTrash size={14} />
        </IconButton>
      ) : null}
    </div>
  );
}
