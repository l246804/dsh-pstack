/** General pstack settings shown in the configuration dialog. */

import { useEffect, useState, type ReactElement } from "react";

import { messageOf } from "../lib/message.ts";
import {
  Notice,
  Loading,
  Button,
  Switch,
  SettingGroup,
  SettingRow,
  Input,
} from "../components/ui.tsx";
import type { PstackTranslations } from "../locales/index.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  type PotetoCheckpointSettings,
} from "../../poteto/checkpoint-settings.ts";

export interface PotetoSettingsApi {
  readDefault(): Promise<boolean>;
  writeDefault(enabled: boolean): Promise<string | null>;
  readAgentTeamDefault(): Promise<boolean>;
  writeAgentTeamDefault(enabled: boolean): Promise<string | null>;
  readSubagentModelRestriction(): Promise<boolean>;
  writeSubagentModelRestriction(enabled: boolean): Promise<string | null>;
  readCheckpoint(): Promise<PotetoCheckpointSettings>;
  writeCheckpoint(settings: PotetoCheckpointSettings): Promise<string | null>;
}

type SessionSwitch = "poteto" | "agentTeam" | "restrictSubagentModels";
type SettingKey = SessionSwitch | "checkpoint";
type FieldKey = "contextPercent" | "triggerTurns" | "repeatTurns";
type ErrorKey = SettingKey | FieldKey;

interface CheckpointDraft {
  readonly contextPercent: string;
  readonly triggerTurns: string;
  readonly repeatTurns: string;
}

function draftOf(settings: PotetoCheckpointSettings): CheckpointDraft {
  return {
    contextPercent: String(settings.contextPercent),
    triggerTurns: String(settings.triggerTurns),
    repeatTurns: String(settings.repeatTurns),
  };
}

function parseDraftValue(text: string, min: number, max: number): number | undefined {
  const trimmed = text.trim();
  if (!/^\d+$/u.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
}

export function GeneralSettingsView(props: {
  api: PotetoSettingsApi;
  translations: PstackTranslations;
}): ReactElement {
  const { api, translations } = props;
  const t = translations.poteto;
  const [sessionSwitches, setSessionSwitches] = useState<Record<SessionSwitch, boolean>>({
    poteto: false,
    agentTeam: false,
    restrictSubagentModels: false,
  });
  const [draft, setDraft] = useState<CheckpointDraft>(() =>
    draftOf(DEFAULT_POTETO_CHECKPOINT_SETTINGS),
  );
  const [saved, setSaved] = useState<PotetoCheckpointSettings>(DEFAULT_POTETO_CHECKPOINT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<SettingKey | null>(null);
  const [loadError, setLoadError] = useState<string | undefined>();
  const [error, setError] = useState<{ key: ErrorKey; message: string } | undefined>();
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let live = true;
    void Promise.all([
      api.readDefault(),
      api.readAgentTeamDefault(),
      api.readSubagentModelRestriction(),
      api.readCheckpoint(),
    ]).then(
      ([poteto, agentTeam, restrictSubagentModels, checkpoint]) => {
        if (live) {
          setSessionSwitches({ poteto, agentTeam, restrictSubagentModels });
          setDraft(draftOf(checkpoint));
          setSaved(checkpoint);
          setLoading(false);
        }
      },
      (reason: unknown) => {
        if (!live) return;
        setLoadError(t("checkpointLoadFailed", { message: messageOf(reason) }));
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

  const change = (key: SessionSwitch, next: boolean, write: () => Promise<string | null>): void => {
    setPending(key);
    setError(undefined);
    void write()
      .then(
        (failure) => {
          if (failure === null) {
            setSessionSwitches((current) => ({ ...current, [key]: next }));
          } else setError({ key, message: failure });
        },
        (reason: unknown) => {
          setError({ key, message: messageOf(reason) });
        },
      )
      .finally(() => setPending(null));
  };

  const editDraft = (key: FieldKey, value: string): void => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(undefined);
  };

  const saveCheckpoint = (): void => {
    if (pending !== null) return;
    const contextPercent = parseDraftValue(draft.contextPercent, 1, 100);
    if (contextPercent === undefined) {
      setError({ key: "contextPercent", message: t("checkpointInvalid") });
      return;
    }
    const triggerTurns = parseDraftValue(draft.triggerTurns, 1, 1000);
    if (triggerTurns === undefined) {
      setError({ key: "triggerTurns", message: t("checkpointInvalid") });
      return;
    }
    const repeatTurns = parseDraftValue(draft.repeatTurns, 1, 1000);
    if (repeatTurns === undefined) {
      setError({ key: "repeatTurns", message: t("checkpointInvalid") });
      return;
    }
    if (
      contextPercent === saved.contextPercent &&
      triggerTurns === saved.triggerTurns &&
      repeatTurns === saved.repeatTurns
    ) {
      setDraft(draftOf(saved));
      return;
    }
    setPending("checkpoint");
    setError(undefined);
    void api
      .writeCheckpoint({ contextPercent, triggerTurns, repeatTurns })
      .then(
        (failure) => {
          if (failure === null) {
            const next = { contextPercent, triggerTurns, repeatTurns };
            setSaved(next);
            setDraft(draftOf(next));
          } else setError({ key: "checkpoint", message: failure });
        },
        (reason: unknown) => {
          setError({ key: "checkpoint", message: messageOf(reason) });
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
    <div className="pstack-setting-groups">
      <SettingGroup title={t("sessionPreferencesTitle")}>
        <SettingRow
          title={t("label")}
          description={t("defaultDescription")}
          error={error?.key === "poteto" ? error.message : undefined}
        >
          <Switch
            checked={sessionSwitches.poteto}
            disabled={pending !== null}
            label={t("label")}
            onChange={(next) => change("poteto", next, () => api.writeDefault(next))}
          />
        </SettingRow>
        <SettingRow
          title={t("agentTeamLabel")}
          description={t("agentTeamDescription")}
          error={error?.key === "agentTeam" ? error.message : undefined}
        >
          <Switch
            checked={sessionSwitches.agentTeam}
            disabled={pending !== null}
            label={t("agentTeamLabel")}
            onChange={(next) => change("agentTeam", next, () => api.writeAgentTeamDefault(next))}
          />
        </SettingRow>
        <SettingRow
          title={t("subagentModelRestrictionLabel")}
          description={t("subagentModelRestrictionDescription")}
          error={error?.key === "restrictSubagentModels" ? error.message : undefined}
        >
          <Switch
            checked={sessionSwitches.restrictSubagentModels}
            disabled={pending !== null}
            label={t("subagentModelRestrictionLabel")}
            onChange={(next) =>
              change("restrictSubagentModels", next, () => api.writeSubagentModelRestriction(next))
            }
          />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t("checkpointTitle")}>
        <SettingRow
          title={t("checkpointContextLabel")}
          description={t("checkpointContextDescription")}
          error={error?.key === "contextPercent" ? error.message : undefined}
        >
          <div className="pstack-number-field">
            <Input
              className="pstack-number-input"
              type="number"
              min={1}
              max={100}
              step={1}
              value={draft.contextPercent}
              disabled={pending !== null}
              aria-label={t("checkpointContextLabel")}
              onChange={(event) => editDraft("contextPercent", event.target.value)}
              onBlur={saveCheckpoint}
            />
            <span className="pstack-number-suffix">%</span>
          </div>
        </SettingRow>
        <SettingRow
          title={t("checkpointTriggerLabel")}
          description={t("checkpointTriggerDescription")}
          error={error?.key === "triggerTurns" ? error.message : undefined}
        >
          <div className="pstack-number-field">
            <Input
              className="pstack-number-input"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={draft.triggerTurns}
              disabled={pending !== null}
              aria-label={t("checkpointTriggerLabel")}
              onChange={(event) => editDraft("triggerTurns", event.target.value)}
              onBlur={saveCheckpoint}
            />
            <span className="pstack-number-suffix">{t("checkpointTurnUnit")}</span>
          </div>
        </SettingRow>
        <SettingRow
          title={t("checkpointRepeatLabel")}
          description={t("checkpointRepeatDescription")}
          error={error?.key === "repeatTurns" ? error.message : undefined}
        >
          <div className="pstack-number-field">
            <Input
              className="pstack-number-input"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={draft.repeatTurns}
              disabled={pending !== null}
              aria-label={t("checkpointRepeatLabel")}
              onChange={(event) => editDraft("repeatTurns", event.target.value)}
              onBlur={saveCheckpoint}
            />
            <span className="pstack-number-suffix">{t("checkpointTurnUnit")}</span>
          </div>
        </SettingRow>
        {error?.key === "checkpoint" ? <Notice tone="error">{error.message}</Notice> : null}
      </SettingGroup>
    </div>
  );
}
