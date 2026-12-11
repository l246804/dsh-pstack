/** General pstack settings shown in the configuration dialog. */

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactElement,
  type Ref,
} from "react";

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
  resolveCheckpointClose,
  type SettingsCloseHandle,
  type SettingsCloseOutcome,
} from "./settings-close.ts";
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
  ref: Ref<SettingsCloseHandle>;
}): ReactElement {
  const { api, translations, ref } = props;
  const t = translations.poteto;
  const [sessionSwitches, setSessionSwitches] = useState<Record<SessionSwitch, boolean>>({
    poteto: false,
    agentTeam: false,
    restrictSubagentModels: false,
  });
  const [draft, setDraft] = useState<CheckpointDraft>(() =>
    draftOf(DEFAULT_POTETO_CHECKPOINT_SETTINGS),
  );
  const saved = useRef(DEFAULT_POTETO_CHECKPOINT_SETTINGS);
  const focusedCheckpointInput = useRef<HTMLInputElement | null>(null);
  const writes = useRef(new Map<SettingKey, Promise<boolean>>());
  const checkpointSaveFailed = useRef(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
          saved.current = checkpoint;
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

  useImperativeHandle(ref, () => ({
    prepareToClose() {
      focusedCheckpointInput.current?.blur();
      const finish = (results: readonly boolean[]): SettingsCloseOutcome => {
        const dirty = checkpointFields.some(({ key }) => {
          const value = parseDraftValue(draft[key], 1, CHECKPOINT_FIELD_MAXIMUM[key]);
          return value !== saved.current[key];
        });
        const outcome = resolveCheckpointClose({
          saveFailed: checkpointSaveFailed.current,
          pendingFailed: results.includes(false),
          dirty,
        });
        if (outcome === "keep-open") checkpointSaveFailed.current = false;
        return outcome;
      };
      const pending = [...writes.current.values()];
      return pending.length === 0 ? finish([]) : Promise.all(pending).then(finish);
    },
  }));

  const persist = (
    key: SettingKey,
    write: () => Promise<string | null>,
    onSaved: () => void,
  ): void => {
    if (writes.current.has(key)) return;
    setSaving(true);
    setError(undefined);
    const pending = (async () => {
      try {
        const failure = await write();
        if (failure !== null) {
          setError({ key, message: failure });
          return false;
        }
        onSaved();
        return true;
      } catch (reason) {
        setError({ key, message: describeError(reason) });
        return false;
      }
    })().then((success) => {
      if (key === "checkpoint") checkpointSaveFailed.current = !success;
      writes.current.delete(key);
      setSaving(writes.current.size > 0);
      return success;
    });
    writes.current.set(key, pending);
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
    checkpointSaveFailed.current = false;
    setDraft((current) => ({ ...current, [key]: value }));
    setError(undefined);
  };

  const saveCheckpoint = (): void => {
    if (saving || writes.current.has("checkpoint")) return;
    const next = { ...DEFAULT_POTETO_CHECKPOINT_SETTINGS };
    for (const { key } of checkpointFields) {
      const value = parseDraftValue(draft[key], 1, CHECKPOINT_FIELD_MAXIMUM[key]);
      if (value === undefined) {
        setError({ key, message: t("checkpointInvalid") });
        return;
      }
      next[key] = value;
    }
    if (checkpointFields.every(({ key }) => next[key] === saved.current[key])) {
      setDraft(draftOf(saved.current));
      return;
    }
    persist(
      "checkpoint",
      () => api.writeCheckpoint(next),
      () => {
        saved.current = next;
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
              disabled={saving}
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
                disabled={saving}
                aria-label={t(label)}
                onChange={(event) => editDraft(key, event.target.value)}
                onFocus={(event) => {
                  focusedCheckpointInput.current = event.currentTarget;
                }}
                onBlur={() => {
                  focusedCheckpointInput.current = null;
                  saveCheckpoint();
                }}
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
