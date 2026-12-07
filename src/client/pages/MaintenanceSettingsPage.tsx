/** Repair tab for scanning and queueing legacy session repair. */

import { useMemo, useRef, useState, type ReactElement } from "react";

import { Button, Checkbox, Modal } from "@deepseek-ai/dsh-client-ui-primitives/client";
import { Loading, SettingRow } from "../components/ui.tsx";
import { describeError } from "../../lib/errors.ts";
import { showToast } from "../lib/toast.ts";
import type { PstackTranslations } from "../locales/index.ts";
import type {
  LegacySessionInfo,
  MaintenanceFailure,
  MaintenanceScanResult,
} from "../../poteto/maintenance-types.ts";

/** Host methods consumed by the maintenance page. */
export interface MaintenanceSettingsApi {
  scan(): Promise<MaintenanceScanResult>;
  queue(sessionIds: readonly string[]): Promise<{ queued: number }>;
}

interface WorkspaceGroup {
  readonly workspace: string;
  readonly sessions: readonly LegacySessionInfo[];
}

function normalizeWorkspace(workspace: string): string {
  const value = workspace.trim();
  if (value === "/" || /^[A-Za-z]:[\\/]$/.test(value)) return value;
  return value.replace(/[\\/]+$/, "");
}

function workspaceName(workspace: string): string {
  const value = normalizeWorkspace(workspace);
  const index = Math.max(value.lastIndexOf("/"), value.lastIndexOf("\\"));
  return index >= 0 && index < value.length - 1 ? value.slice(index + 1) : value;
}

function groupByWorkspace(sessions: readonly LegacySessionInfo[]): readonly WorkspaceGroup[] {
  const groups = new Map<string, LegacySessionInfo[]>();
  for (const session of sessions) {
    const workspace = normalizeWorkspace(session.workspace);
    const group = groups.get(workspace) ?? [];
    group.push(session);
    groups.set(workspace, group);
  }
  return [...groups.entries()]
    .map(([workspace, entries]) => ({ workspace, sessions: entries }))
    .sort((left, right) => left.workspace.localeCompare(right.workspace));
}

export function MaintenanceSettingsView(props: {
  api: MaintenanceSettingsApi;
  translations: PstackTranslations;
}): ReactElement {
  const { api, translations } = props;
  const t = translations.config;
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState<readonly LegacySessionInfo[] | undefined>();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [failures, setFailures] = useState<readonly MaintenanceFailure[]>([]);
  const [scanning, setScanning] = useState(false);
  const [queuing, setQueuing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const scanSequence = useRef(0);

  const groups = useMemo(() => groupByWorkspace(sessions ?? []), [sessions]);
  const selectedCount =
    sessions?.filter((session) => selectedIds.has(session.sessionId)).length ?? 0;

  const scan = (): void => {
    const sequence = ++scanSequence.current;
    setScanning(true);
    setSessions(undefined);
    setSelectedIds(new Set());
    setFailures([]);
    setError(undefined);
    void api
      .scan()
      .then(
        (result) => {
          if (sequence !== scanSequence.current) return;
          setSessions(result.sessions);
          setSelectedIds(new Set(result.sessions.map((session) => session.sessionId)));
          setFailures(result.failures);
        },
        (reason: unknown) => {
          if (sequence !== scanSequence.current) return;
          setError(t("maintenanceScanFailed", { message: describeError(reason) }));
        },
      )
      .finally(() => {
        if (sequence === scanSequence.current) setScanning(false);
      });
  };

  const openDialog = (): void => {
    setConfirmOpen(false);
    setOpen(true);
    scan();
  };

  const toggle = (sessionId: string, selected: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (selected) next.add(sessionId);
      else next.delete(sessionId);
      return next;
    });
  };

  const requestRepair = (): void => {
    if (selectedCount === 0) return;
    setConfirmOpen(true);
  };

  const confirmRepair = (): void => {
    const selected = sessions?.filter((session) => selectedIds.has(session.sessionId)) ?? [];
    if (selected.length === 0) {
      setConfirmOpen(false);
      return;
    }
    setQueuing(true);
    void api
      .queue(selected.map((session) => session.sessionId))
      .then(
        (result) => {
          setConfirmOpen(false);
          setOpen(false);
          showToast({
            tone: "success",
            text: t("maintenanceQueued", { count: result.queued }),
          });
        },
        (reason: unknown) => {
          setConfirmOpen(false);
          showToast({
            tone: "error",
            text: t("maintenanceRepairFailed", { message: describeError(reason) }),
          });
        },
      )
      .finally(() => setQueuing(false));
  };

  return (
    <>
      <section aria-label={t("maintenanceTitle")}>
        <SettingRow title={t("maintenanceTitle")} description={t("maintenanceDescription")}>
          <Button variant="outline" size="sm" onClick={openDialog}>
            {t("maintenanceOpen")}
          </Button>
        </SettingRow>
      </section>

      {open ? (
        <Modal
          open
          title={t("maintenanceTitle")}
          description={t("maintenanceDescription")}
          closeLabel={translations.common("close")}
          onClose={() => {
            setConfirmOpen(false);
            setOpen(false);
          }}
          className="pstack-maintenance-panel"
          contentClassName="pstack-modal-content"
          footer={
            <>
              <span className="pstack-copy pstack-description">
                {t("maintenanceSelectedCount", { count: selectedCount })}
              </span>
              <Button variant="outline" disabled={scanning || queuing} onClick={scan}>
                {scanning ? t("maintenanceScanning") : t("maintenanceScan")}
              </Button>
              <Button
                variant="primary"
                disabled={queuing || selectedCount === 0}
                onClick={requestRepair}
              >
                {t("maintenanceRepair")}
              </Button>
            </>
          }
        >
          <div className="pstack-scroll">
            {error === undefined ? null : (
              <p className="pstack-description" role="alert">
                {error}
              </p>
            )}
            {failures.length === 0 ? null : (
              <p className="pstack-description" role="alert">
                {t("maintenanceScanFailed", {
                  message: failures
                    .map((failure) => `${failure.sessionId}: ${failure.message}`)
                    .join("; "),
                })}
              </p>
            )}

            {scanning && sessions === undefined ? (
              <Loading>{t("maintenanceScanning")}</Loading>
            ) : sessions === undefined ? null : sessions.length === 0 ? (
              <p className="pstack-description">{t("maintenanceScanEmpty")}</p>
            ) : (
              <div className="pstack-section">
                {groups.map((group) => (
                  <div className="pstack-stack" key={group.workspace}>
                    <header className="pstack-section-head">
                      <h4>
                        <span className="pstack-caption">{t("maintenanceWorkspaceLabel")} </span>
                        {group.workspace === ""
                          ? t("maintenanceWorkspaceUnknown")
                          : workspaceName(group.workspace)}
                      </h4>
                      <span className="pstack-caption">
                        {t("maintenanceSessionCount", { count: group.sessions.length })}
                      </span>
                    </header>
                    {group.workspace === "" ? null : (
                      <p className="pstack-caption">
                        {t("maintenanceWorkspacePath")} <code>{group.workspace}</code>
                      </p>
                    )}
                    <ul className="pstack-list">
                      {group.sessions.map((session) => (
                        <li
                          className="pstack-card"
                          data-selected={selectedIds.has(session.sessionId)}
                          key={session.sessionId}
                        >
                          <Checkbox
                            checked={selectedIds.has(session.sessionId)}
                            label={session.title}
                            onChange={(selected) => toggle(session.sessionId, selected)}
                          />
                          <div className="pstack-description">
                            {session.enabled ? t("maintenanceEnabled") : t("maintenanceDisabled")}
                            {" · "}
                            {t("maintenanceEventCount", { count: session.eventCount })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      ) : null}

      {confirmOpen ? (
        <Modal
          open
          tone="warning"
          title={t("maintenanceConfirmTitle")}
          description={t("maintenanceConfirmDescription", { count: selectedCount })}
          closeLabel={translations.common("close")}
          onClose={() => {
            if (!queuing) setConfirmOpen(false);
          }}
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                disabled={queuing}
                onClick={() => setConfirmOpen(false)}
              >
                {translations.common("cancel")}
              </Button>
              <Button type="button" variant="primary" disabled={queuing} onClick={confirmRepair}>
                {queuing ? t("maintenanceConfirming") : t("maintenanceConfirm")}
              </Button>
            </>
          }
        />
      ) : null}
    </>
  );
}
