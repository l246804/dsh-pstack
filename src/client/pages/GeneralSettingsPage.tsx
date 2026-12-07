/** General pstack settings shown in the configuration dialog. */

import { useEffect, useState, type ReactElement } from "react";

import { describeError } from "../../lib/errors.ts";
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
  CHECKPOINT_FIELD_MAXIMUM,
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
type FieldKey = keyof PotetoCheckpointSettings;
type ErrorKey = SettingKey | FieldKey;
type CheckpointDraft = Record<FieldKey, string>;

const checkpointFields = [
  {
    key: "contextPercent",
    label: "checkpointContextLabel",
    description: "checkpointContextDescription",
  },
  {
    key: "triggerTurns",
    label: "checkpointTriggerLabel",
    description: "checkpointTriggerDescription",
  },
  {
    key: "repeatTurns",
    label: "checkpointRepeatLabel",
    description: "checkpointRepeatDescription",
  },
] as const;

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
  onDirtyChange?: (dirty: boolean) => void;
}): ReactElement {
  const { api, translations, onDirtyChange } = props;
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
  const [pending, setPending] = useState<ReadonlySet<SettingKey>>(() => new Set());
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
        setLoadError(t("checkpointLoadFailed", { message: describeError(reason) }));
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

  const checkpointDirty = checkpointFields.some(({ key }) => {
    const value = parseDraftValue(draft[key], 1, CHECKPOINT_FIELD_MAXIMUM[key]);
    return value !== saved[key];
  });

  useEffect(() => {
    onDirtyChange?.(checkpointDirty);
  }, [checkpointDirty, onDirtyChange]);

  const persist = (
    key: SettingKey,
    write: () => Promise<string | null>,
    onSaved: () => void,
  ): void => {
    setPending((current) => new Set(current).add(key));
    setError(undefined);
    void write()
      .then(
        (failure) => {
          if (failure === null) onSaved();
          else setError({ key, message: failure });
        },
        (reason: unknown) => setError({ key, message: describeError(reason) }),
      )
      .finally(() =>
        setPending((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        }),
      );
  };

  const sessionFields = [
    {
      key: "poteto",
      label: "label",
      description: "defaultDescription",
      write: (next: boolean) => api.writeDefault(next),
    },
    {
      key: "agentTeam",
      label: "agentTeamLabel",
      description: "agentTeamDescription",
      write: (next: boolean) => api.writeAgentTeamDefault(next),
    },
    {
      key: "restrictSubagentModels",
      label: "subagentModelRestrictionLabel",
      description: "subagentModelRestrictionDescription",
      write: (next: boolean) => api.writeSubagentModelRestriction(next),
    },
  ] as const;

  const editDraft = (key: FieldKey, value: string): void => {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(undefined);
  };

  const saveCheckpoint = (): void => {
    if (pending.size > 0) return;
    const next = { ...DEFAULT_POTETO_CHECKPOINT_SETTINGS };
    for (const { key } of checkpointFields) {
      const value = parseDraftValue(draft[key], 1, CHECKPOINT_FIELD_MAXIMUM[key]);
      if (value === undefined) {
        setError({ key, message: t("checkpointInvalid") });
        return;
      }
      next[key] = value;
    }
    if (checkpointFields.every(({ key }) => next[key] === saved[key])) {
      setDraft(draftOf(saved));
      return;
    }
    persist(
      "checkpoint",
      () => api.writeCheckpoint(next),
      () => {
        setSaved(next);
        setDraft(draftOf(next));
      },
    );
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
        {sessionFields.map(({ key, label, description, write }) => (
          <SettingRow
            key={key}
            title={t(label)}
            description={t(description)}
            error={error?.key === key ? error.message : undefined}
          >
            <Switch
              checked={sessionSwitches[key]}
              disabled={pending.size > 0}
              label={t(label)}
              onChange={(next) =>
                persist(
                  key,
                  () => write(next),
                  () => {
                    setSessionSwitches((current) => ({ ...current, [key]: next }));
                  },
                )
              }
            />
          </SettingRow>
        ))}
      </SettingGroup>
      <SettingGroup title={t("checkpointTitle")}>
        {checkpointFields.map(({ key, label, description }) => (
          <SettingRow
            key={key}
            title={t(label)}
            description={t(description)}
            error={error?.key === key ? error.message : undefined}
          >
            <div className="pstack-number-field">
              <Input
                className="pstack-number-input"
                type="number"
                min={1}
                max={CHECKPOINT_FIELD_MAXIMUM[key]}
                step={1}
                value={draft[key]}
                disabled={pending.size > 0}
                aria-label={t(label)}
                onChange={(event) => editDraft(key, event.target.value)}
                onBlur={saveCheckpoint}
              />
              <span className="pstack-number-suffix">
                {key === "contextPercent" ? "%" : t("checkpointTurnUnit")}
              </span>
            </div>
          </SettingRow>
        ))}
        {error?.key === "checkpoint" ? <Notice tone="error">{error.message}</Notice> : null}
      </SettingGroup>
    </div>
  );
}
