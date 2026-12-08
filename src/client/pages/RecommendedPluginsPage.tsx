/** Related official plugins for the pstack plugin configuration dialog. */

import { useEffect, useRef, useState, type ReactElement } from "react";
import type { BundleInfo, ChangeResult } from "@deepseek-ai/dsh-api-remotes/client";
import { Tag, type TagTone } from "@deepseek-ai/dsh-client-ui-primitives/client";

import {
  IconCheckCircle,
  IconGitBranch,
  IconMonitor,
  IconRefresh,
  IconRepeat,
  IconSearch,
  IconTerminal,
  type IconComponent,
} from "../components/icons.tsx";
import { describeError } from "../../lib/errors.ts";
import { showToast, type ToastMessage } from "../lib/toast.ts";
import { Notice, Loading, Button, IconButton, Spinner, Switch } from "../components/ui.tsx";
import type { PstackTranslations, PluginsKey } from "../locales/index.ts";

export interface PluginManagerApi {
  listBundles(): Promise<readonly BundleInfo[]>;
  setBundleEnabled(name: string, enabled: boolean): Promise<ChangeResult>;
}

type PluginGroupId = "recommended" | "normal";

interface RelatedPlugin {
  readonly name: string;
  readonly titleKey: PluginsKey;
  readonly descriptionKey: PluginsKey;
  readonly icon: IconComponent;
}

interface PluginGroup {
  readonly id: PluginGroupId;
  readonly titleKey: PluginsKey;
  readonly plugins: readonly RelatedPlugin[];
}

const PLUGIN_GROUPS: readonly PluginGroup[] = [
  {
    id: "recommended",
    titleKey: "groupRecommended",
    plugins: [
      {
        name: "@deepseek-ai/dsh-experimental-forge-bundle",
        titleKey: "recommendedForgeTitle",
        descriptionKey: "recommendedForgeDescription",
        icon: IconGitBranch,
      },
      {
        name: "@deepseek-ai/dsh-experimental-session-search",
        titleKey: "recommendedSessionSearchTitle",
        descriptionKey: "recommendedSessionSearchDescription",
        icon: IconSearch,
      },
    ],
  },
  {
    id: "normal",
    titleKey: "groupNormal",
    plugins: [
      {
        name: "@deepseek-ai/dsh-cua-bundle",
        titleKey: "recommendedCuaTitle",
        descriptionKey: "recommendedCuaDescription",
        icon: IconMonitor,
      },
      {
        name: "@deepseek-ai/dsh-experimental-terminal-bundle",
        titleKey: "recommendedTerminalTitle",
        descriptionKey: "recommendedTerminalDescription",
        icon: IconTerminal,
      },
      {
        name: "@deepseek-ai/dsh-experimental-ralph-bundle",
        titleKey: "recommendedRalphTitle",
        descriptionKey: "recommendedRalphDescription",
        icon: IconRepeat,
      },
    ],
  },
];

const ALL = "__all__";

export function RecommendedPluginsView(props: {
  api: PluginManagerApi;
  translations: PstackTranslations;
}): ReactElement {
  const [bundles, setBundles] = useState<readonly BundleInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState<string | undefined>();
  const [messages, setMessages] = useState<Record<string, ToastMessage>>({});
  const loadSequence = useRef(0);
  const { api, translations } = props;
  const t = translations.plugins;
  const common = translations.common;

  const load = async (): Promise<void> => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError(undefined);
    try {
      const next = await api.listBundles();
      if (sequence === loadSequence.current) setBundles(next);
    } catch (reason) {
      if (sequence === loadSequence.current) {
        setError(t("loadFailed", { message: describeError(reason) }));
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [api, t]);

  const byName = new Map(bundles.map((bundle) => [bundle.name, bundle]));
  const recommended = PLUGIN_GROUPS.find((group) => group.id === "recommended")!;
  const recommendedEnabled = recommended.plugins.filter(
    (plugin) => byName.get(plugin.name)?.enabled === true,
  ).length;
  const targets = recommended.plugins.flatMap((plugin) => {
    const bundle = byName.get(plugin.name);
    return switchable(bundle) && !bundle.enabled ? [bundle] : [];
  });
  const enableable = targets.length;

  const toggle = async (bundle: BundleInfo): Promise<void> => {
    setBusy(bundle.name);
    setMessages((current) => {
      const next = { ...current };
      delete next[bundle.name];
      return next;
    });
    try {
      const change = await api.setBundleEnabled(bundle.name, !bundle.enabled);
      setMessages((current) => ({
        ...current,
        [bundle.name]: changeNotice(t, bundle.name, change),
      }));
      await load();
    } catch (reason) {
      setMessages((current) => ({
        ...current,
        [bundle.name]: {
          tone: "error",
          text: t("pluginChangeFailed", { name: bundle.name, reason: describeError(reason) }),
        },
      }));
    } finally {
      setBusy(undefined);
    }
  };

  const enableAll = async (): Promise<void> => {
    if (targets.length === 0) return;
    setBusy(ALL);
    setMessages({});
    let settled = 0;
    let restarts = 0;
    let unsettled = 0;
    for (const bundle of targets) {
      try {
        const change = await api.setBundleEnabled(bundle.name, true);
        if (change.application === "restart-required") restarts += 1;
        if (change.application === "applied") settled += 1;
        else if (change.application !== "restart-required") unsettled += 1;
      } catch {
        unsettled += 1;
      }
    }
    await load();
    setBusy(undefined);
    showToast(
      unsettled > 0
        ? { tone: "error", text: t("enableAllPartial", { settled, restarts, unsettled }) }
        : restarts > 0
          ? { tone: "warn", text: t("enableAllRestart", { count: restarts }) }
          : { tone: "success", text: t("enableAllDone", { count: settled }) },
    );
  };

  return (
    <section className="pstack-section">
      <header className="pstack-section-head">
        <p className="pstack-description pstack-copy">{t("pluginsSubtitle")}</p>
        <div className="pstack-actions">
          <Tag
            tone={
              recommendedEnabled === recommended.plugins.length
                ? "success"
                : recommendedEnabled === 0
                  ? "neutral"
                  : "info"
            }
          >
            {t("pluginsSummary", {
              enabled: recommendedEnabled,
              total: recommended.plugins.length,
            })}
          </Tag>
          <Button
            variant="outline"
            size="sm"
            icon={busy === ALL ? <Spinner size={13} /> : <IconCheckCircle size={13} />}
            disabled={loading || busy !== undefined || enableable === 0}
            onClick={() => void enableAll()}
          >
            {busy === ALL
              ? t("enableAllBusy")
              : enableable === 0 && recommendedEnabled === recommended.plugins.length
                ? t("enableAllComplete")
                : t("enableAll")}
          </Button>
          <IconButton
            label={common("refresh")}
            disabled={loading || busy !== undefined}
            onClick={() => {
              setMessages({});
              void load();
            }}
          >
            {loading ? <Spinner size={14} /> : <IconRefresh size={14} />}
          </IconButton>
        </div>
      </header>
      {error === undefined ? null : <Notice tone="error">{error}</Notice>}
      {loading && bundles.length === 0 ? (
        <Loading>{t("loadingStatus")}</Loading>
      ) : error !== undefined && bundles.length === 0 ? (
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {common("retry")}
        </Button>
      ) : (
        <>
          {PLUGIN_GROUPS.map((group) => (
            <section className="pstack-stack" key={group.id}>
              <h4>{t(group.titleKey)}</h4>
              <ul className="pstack-list">
                {group.plugins.map((plugin) => {
                  const bundle = byName.get(plugin.name);
                  const status = bundleStatus(bundle, t);
                  const canSwitch = switchable(bundle);
                  const title = t(plugin.titleKey);
                  const action = bundle?.enabled === true ? t("disablePlugin") : t("enablePlugin");
                  const PluginIcon = plugin.icon;
                  const message = messages[plugin.name];
                  return (
                    <li className="pstack-card pstack-plugin-card" key={plugin.name}>
                      <span className="pstack-icon pstack-plugin-icon">
                        <PluginIcon size={18} />
                      </span>
                      <div className="pstack-copy">
                        <div
                          className="pstack-row"
                          title={bundle?.error?.diagnostic ?? bundle?.readOnlyReason}
                        >
                          <span className="pstack-heading">{title}</span>
                          <Tag tone={status.tone}>{status.label}</Tag>
                        </div>
                        <code className="pstack-caption">{plugin.name}</code>
                        <p className="pstack-description">{t(plugin.descriptionKey)}</p>
                        {message === undefined ? null : (
                          <Tag
                            className="pstack-wrap"
                            tone={
                              message.tone === "error"
                                ? "danger"
                                : message.tone === "warn"
                                  ? "warning"
                                  : message.tone
                            }
                          >
                            {message.text}
                          </Tag>
                        )}
                      </div>
                      <Switch
                        checked={bundle?.enabled === true}
                        disabled={!canSwitch || busy !== undefined || loading}
                        label={`${action} ${title}`}
                        onChange={() => (bundle === undefined ? undefined : void toggle(bundle))}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </section>
  );
}

function switchable(bundle: BundleInfo | undefined): bundle is BundleInfo {
  return (
    bundle !== undefined &&
    bundle.availability !== "missing" &&
    bundle.error === undefined &&
    bundle.readOnlyReason === undefined
  );
}

function bundleStatus(
  bundle: BundleInfo | undefined,
  t: PstackTranslations["plugins"],
): { label: string; tone: TagTone } {
  if (bundle === undefined || bundle.availability === "missing") {
    return { label: t("pluginMissing"), tone: "warning" };
  }
  if (bundle.error !== undefined) return { label: t("pluginUnavailable"), tone: "danger" };
  if (bundle.readOnlyReason !== undefined) {
    return { label: t("pluginReadOnly"), tone: "neutral" };
  }
  return bundle.enabled
    ? { label: t("pluginEnabled"), tone: "success" }
    : { label: t("pluginDisabled"), tone: "neutral" };
}

function changeNotice(
  t: PstackTranslations["plugins"],
  name: string,
  change: ChangeResult,
): ToastMessage {
  switch (change.application) {
    case "applied":
      return { tone: "success", text: t("pluginChangeApplied", { name }) };
    case "restart-required":
      return {
        tone: "warn",
        text:
          change.restartReason === undefined
            ? t("pluginChangeRestart", { name })
            : t("pluginChangeRestartReason", { name, reason: change.restartReason }),
      };
    case "overridden":
      return { tone: "warn", text: t("pluginChangeOverridden", { name }) };
    case "cancelled":
      return { tone: "neutral", text: t("pluginChangeCancelled", { name }) };
    case "failed":
      return {
        tone: "error",
        text: t("pluginChangeFailed", {
          name,
          reason: describeChangeError(t, change.error),
        }),
      };
  }
}

function describeChangeError(
  t: PstackTranslations["plugins"],
  error: ChangeResult["error"],
): string {
  if (error === undefined) return t("pluginChangeUnknownReason");
  const parts = [error.code, error.diagnostic].filter(
    (part): part is string => part !== undefined && part.trim() !== "",
  );
  return parts.length === 0 ? t("pluginChangeUnknownReason") : parts.join(": ");
}
