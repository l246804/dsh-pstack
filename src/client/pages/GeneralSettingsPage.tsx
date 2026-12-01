/** General pstack settings shown in the configuration dialog. */

import { useEffect, useState, type ReactElement } from "react";

import { messageOf } from "../lib/message.ts";
import { Notice, Loading, Button, Switch, SettingRow } from "../components/ui.tsx";
import type { PstackTranslations } from "../locales/index.ts";

export interface PotetoSettingsApi {
  readDefault(): Promise<boolean>;
  writeDefault(enabled: boolean): Promise<string | null>;
  readAgentTeamDefault(): Promise<boolean>;
  writeAgentTeamDefault(enabled: boolean): Promise<string | null>;
}

type SettingKey = "poteto" | "agentTeam";

export function GeneralSettingsView(props: {
  api: PotetoSettingsApi;
  translations: PstackTranslations;
}): ReactElement {
  const { api, translations } = props;
  const t = translations.poteto;
  const [enabled, setEnabled] = useState(false);
  const [agentTeamEnabled, setAgentTeamEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<SettingKey | null>(null);
  const [loadError, setLoadError] = useState<string | undefined>();
  const [error, setError] = useState<{ key: SettingKey; message: string } | undefined>();
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let live = true;
    void Promise.all([api.readDefault(), api.readAgentTeamDefault()]).then(
      ([poteto, agentTeam]) => {
        if (live) {
          setEnabled(poteto);
          setAgentTeamEnabled(agentTeam);
          setLoading(false);
        }
      },
      (reason: unknown) => {
        if (!live) return;
        setLoadError(t("defaultFailed", { message: messageOf(reason) }));
        setLoading(false);
      },
    );
    return () => {
      live = false;
    };
  }, [api, t, reloadToken]);

  const reload = (): void => {
    setLoading(true);
    setLoadError(undefined);
    setReloadToken((token) => token + 1);
  };

  const change = (key: SettingKey, next: boolean): void => {
    setPending(key);
    setError(undefined);
    const request = key === "poteto" ? api.writeDefault(next) : api.writeAgentTeamDefault(next);
    void request
      .then(
        (failure) => {
          if (failure === null) {
            if (key === "poteto") setEnabled(next);
            else setAgentTeamEnabled(next);
          } else setError({ key, message: failure });
        },
        (reason: unknown) => {
          setError({ key, message: messageOf(reason) });
        },
      )
      .finally(() => setPending(null));
  };

  if (loading) {
    return <Loading />;
  }

  if (loadError !== undefined) {
    return (
      <Notice tone="error">
        <span>{loadError}</span>
        <Button variant="outline" size="sm" onClick={reload}>
          {translations.common("retry")}
        </Button>
      </Notice>
    );
  }

  return (
    <section aria-label={t("defaultLabel")}>
      <SettingRow
        title={t("defaultLabel")}
        description={t("defaultDescription")}
        error={error?.key === "poteto" ? error.message : undefined}
      >
        <Switch
          checked={enabled}
          disabled={pending !== null}
          label={t("defaultLabel")}
          onChange={(next) => change("poteto", next)}
        />
      </SettingRow>
      <SettingRow
        title={t("agentTeamLabel")}
        description={t("agentTeamDescription")}
        error={error?.key === "agentTeam" ? error.message : undefined}
      >
        <Switch
          checked={agentTeamEnabled}
          disabled={pending !== null}
          label={t("agentTeamLabel")}
          onChange={(next) => change("agentTeam", next)}
        />
      </SettingRow>
    </section>
  );
}
