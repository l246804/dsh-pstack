/** General pstack settings shown in the bundle settings page. */

import { useEffect, useRef, useState, type ReactElement } from "react";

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
import { IconSave, IconUndo } from "../components/icons.tsx";
import type { PstackTranslations } from "../locales/index.ts";
import {
  CHECKPOINT_FIELD_MAXIMUM,
  DEFAULT_POTETO_CHECKPOINT_SETTINGS,
  type PotetoCheckpointSettings,
} from "../../poteto/checkpoint-settings.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_PROMPT,
  POTETO_CHECKPOINT_PROMPT_MAXIMUM,
} from "../../poteto/checkpoint-prompt.ts";

export interface PotetoSettingsApi {
  readDefault(): Promise<boolean>;
  writeDefault(enabled: boolean): Promise<string | null>;
  readAgentTeamDefault(): Promise<boolean>;
  writeAgentTeamDefault(enabled: boolean): Promise<string | null>;
  readSubagentModelRestriction(): Promise<boolean>;
  writeSubagentModelRestriction(enabled: boolean): Promise<string | null>;
  readCheckpoint(): Promise<PotetoCheckpointSettings>;
  writeCheckpoint(settings: PotetoCheckpointSettings): Promise<string | null>;
  readCheckpointPrompt(): Promise<string>;
  writeCheckpointPrompt(prompt: string): Promise<string | null>;
}

type SessionSwitch = "poteto" | "agentTeam" | "restrictSubagentModels";
type SettingKey = SessionSwitch | "checkpoint" | "checkpointPrompt";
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

function revealCheckpointError(element: HTMLDivElement | null): void {
  element?.scrollIntoView({ block: "nearest" });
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
  const [promptDraft, setPromptDraft] = useState(DEFAULT_POTETO_CHECKPOINT_PROMPT);
  const saved = useRef(DEFAULT_POTETO_CHECKPOINT_SETTINGS);
  const savedPrompt = useRef(DEFAULT_POTETO_CHECKPOINT_PROMPT);
  const writes = useRef(new Map<SettingKey, Promise<boolean>>());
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
      api.readCheckpointPrompt(),
    ]).then(
      ([poteto, agentTeam, restrictSubagentModels, checkpoint, prompt]) => {
        if (live) {
          setSessionSwitches({ poteto, agentTeam, restrictSubagentModels });
          setDraft(draftOf(checkpoint));
          saved.current = checkpoint;
          setPromptDraft(prompt);
          savedPrompt.current = prompt;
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
    setDraft((current) => ({ ...current, [key]: value }));
    setError(undefined);
  };

  const editPrompt = (value: string): void => {
    setPromptDraft(value);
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

  const savePrompt = (): void => {
    if (saving || writes.current.has("checkpointPrompt")) return;
    const prompt = promptDraft.trim();
    if (prompt === "" || prompt.length > POTETO_CHECKPOINT_PROMPT_MAXIMUM) {
      setError({
        key: "checkpointPrompt",
        message: t("checkpointPromptInvalid", { max: POTETO_CHECKPOINT_PROMPT_MAXIMUM }),
      });
      return;
    }
    if (prompt === savedPrompt.current) {
      setPromptDraft(prompt);
      return;
    }
    persist(
      "checkpointPrompt",
      () => api.writeCheckpointPrompt(prompt),
      () => {
        savedPrompt.current = prompt;
        setPromptDraft(prompt);
      },
    );
  };

  const restorePrompt = (): void => {
    if (saving || writes.current.has("checkpointPrompt")) return;
    setPromptDraft(DEFAULT_POTETO_CHECKPOINT_PROMPT);
    setError(undefined);
    if (savedPrompt.current === DEFAULT_POTETO_CHECKPOINT_PROMPT) return;
    persist(
      "checkpointPrompt",
      () => api.writeCheckpointPrompt(DEFAULT_POTETO_CHECKPOINT_PROMPT),
      () => {
        savedPrompt.current = DEFAULT_POTETO_CHECKPOINT_PROMPT;
        setPromptDraft(DEFAULT_POTETO_CHECKPOINT_PROMPT);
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
                onBlur={saveCheckpoint}
              />
              <span className="pstack-number-suffix">
                {key === "contextPercent" ? "%" : t("checkpointTurnUnit")}
              </span>
            </div>
          </SettingRow>
        ))}
        {error?.key === "checkpoint" ? (
          <Notice ref={revealCheckpointError} tone="error">
            {error.message}
          </Notice>
        ) : null}
      </SettingGroup>
      <SettingGroup title={t("checkpointPromptTitle")}>
        <SettingRow
          stacked
          title={t("checkpointPromptLabel")}
          description={t("checkpointPromptDescription")}
          error={error?.key === "checkpointPrompt" ? error.message : undefined}
        >
          <div className="pstack-prompt-field">
            <textarea
              className="pstack-prompt-input"
              rows={4}
              value={promptDraft}
              disabled={saving}
              aria-label={t("checkpointPromptLabel")}
              onChange={(event) => editPrompt(event.target.value)}
            />
            <div className="pstack-row pstack-actions">
              <Button
                variant="outline"
                size="sm"
                icon={<IconUndo size={13} />}
                disabled={saving}
                onClick={restorePrompt}
              >
                {t("checkpointPromptRestore")}
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<IconSave size={13} />}
                disabled={saving}
                onClick={savePrompt}
              >
                {translations.common("save")}
              </Button>
            </div>
          </div>
        </SettingRow>
      </SettingGroup>
    </div>
  );
}
