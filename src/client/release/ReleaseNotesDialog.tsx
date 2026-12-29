/** Auto-upgrade release-notes controller, overlay dialog, and slot registration. */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import type { Context } from "@deepseek-ai/cordis";
import { Button, Modal } from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { PropsLocale, PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-layout/client";
import type {} from "@deepseek-ai/dsh-client-connection/client";
import type {} from "@deepseek-ai/dsh-plugin-manager/types";

import type { ReleaseNotesLanguage } from "../../release-notes/format.ts";
import type {
  ReleaseNoteDocument,
  ReleasePrompt,
  ReleaseStatus,
  ReleaseVersionSummary,
} from "../../release-notes/wire.ts";
import { describeError } from "../../lib/errors.ts";
import { NS } from "../locales/namespaces.ts";
import { Notice } from "../components/ui.tsx";
import { ReleaseNotesContent, releaseCatalogT } from "./ReleaseNotesContent.tsx";
import { resolveDefaultLanguage, type ReleaseNotesApi } from "./types.ts";

export const DISMISSED_SESSION_PREFIX = "dsh-pstack:release-dismissed:";
const DIALOG_SELECTOR = '[role="dialog"][aria-modal="true"]';

interface ReleaseControllerSnapshot {
  readonly status: ReleaseStatus | undefined;
}

interface ReleaseController {
  readonly getSnapshot: () => ReleaseControllerSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  readonly refresh: () => Promise<void>;
  readonly bindInvalidations: () => () => void;
  readonly dispose: () => void;
}

/**
 * Reads `getReleaseStatus` serially (at most one in-flight call plus one rerun),
 * notifies subscribers, and refreshes on plugin-manager changes and reconnects.
 */
export function createReleaseController(
  api: ReleaseNotesApi,
  bindEvents?: (onInvalidate: () => void) => () => void,
): ReleaseController {
  let snapshot: ReleaseControllerSnapshot = { status: undefined };
  const listeners = new Set<() => void>();
  let disposed = false;
  let inFlight: Promise<void> | undefined;
  let rerun = false;
  let unbind: (() => void) | undefined;

  const refresh = (): Promise<void> => {
    if (disposed) return Promise.resolve();
    if (inFlight !== undefined) {
      rerun = true;
      return inFlight;
    }
    inFlight = Promise.resolve().then(run);
    return inFlight;
  };

  const run = async (): Promise<void> => {
    try {
      do {
        rerun = false;
        const status = await api.getReleaseStatus();
        if (disposed) return;
        snapshot = { status };
        for (const listener of listeners) listener();
      } while (rerun && !disposed);
    } catch (error) {
      if (!disposed) {
        console.warn("[pstack] could not read release status", error);
      }
    } finally {
      inFlight = undefined;
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
    bindInvalidations: () => {
      if (disposed) return () => {};
      if (unbind === undefined && bindEvents !== undefined) {
        const cleanup = bindEvents(() => {
          void refresh();
        });
        unbind = () => {
          cleanup();
          unbind = undefined;
        };
      }
      return () => {
        unbind?.();
      };
    },
    dispose: () => {
      disposed = true;
      unbind?.();
      unbind = undefined;
      listeners.clear();
    },
  };
}

function readSessionDismissed(version: string): boolean {
  const key = `${DISMISSED_SESSION_PREFIX}${version}`;
  try {
    if (typeof sessionStorage !== "undefined") {
      return sessionStorage.getItem(key) === "1";
    }
  } catch {
    // sessionStorage may throw in restricted browser contexts; use memory below.
  }
  return memoryDismissed.has(key);
}

const memoryDismissed = new Set<string>();

function writeSessionDismissed(version: string): void {
  const key = `${DISMISSED_SESSION_PREFIX}${version}`;
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(key, "1");
      return;
    }
  } catch {
    // Fall through to the in-memory fallback for this page lifetime.
  }
  memoryDismissed.add(key);
}

interface OpenReleaseState {
  readonly activeVersion: string;
  readonly fromVersion: string | null;
  readonly versions: readonly string[];
  readonly repositoryUrl: string;
  readonly availableVersions: readonly ReleaseVersionSummary[];
  readonly initialDocuments: readonly ReleaseNoteDocument[];
}

type ReleaseNotesDialogProps = PropsRuntime<"shell.overlay"> &
  PropsLocale<"pstack.release"> & {
    readonly controller: ReleaseController;
    readonly api: ReleaseNotesApi;
    readonly subscribeLocale: (listener: () => void) => () => void;
    readonly getActiveLocale: () => string;
  };

export function ReleaseNotesDialog(props: ReleaseNotesDialogProps): ReactElement | null {
  const { controller, api, subscribeLocale, getActiveLocale } = props;
  const snapshot = useSyncExternalStore(
    (listener) => controller.subscribe(listener),
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const activeLocale = useSyncExternalStore(subscribeLocale, getActiveLocale, getActiveLocale);

  const [openState, setOpenState] = useState<OpenReleaseState | null>(null);
  const [overrideLanguage, setOverrideLanguage] = useState<ReleaseNotesLanguage | null>(null);
  const [ackError, setAckError] = useState<string | null>(null);
  const [ackPending, setAckPending] = useState(false);

  useEffect(() => {
    void controller.refresh();
  }, [controller]);

  const prompt: ReleasePrompt | undefined = snapshot.status?.prompt;

  const openRef = useRef<OpenReleaseState | null>(null);
  openRef.current = openState;
  // Versions the user closed in this mount (acknowledged or deferred); never auto-reopen them.
  const closedVersionsRef = useRef(new Set<string>());

  // Auto-open when no other dialog is on screen, and yield if another modal opens on top.
  useEffect(() => {
    if (prompt?.kind !== "show") {
      if (openRef.current !== null) {
        openRef.current = null;
        setOpenState(null);
      }
      return;
    }
    if (typeof document === "undefined") return;
    const showPrompt = prompt;

    let cancelled = false;
    let fetching = false;
    let loadedDocs: readonly ReleaseNoteDocument[] | null =
      openRef.current?.initialDocuments ?? null;
    const availableVersions = snapshot.status?.availableVersions ?? [];

    const hasForeignDialog = (): boolean => {
      const own = document.querySelector(".pstack-release-modal");
      const dialogs = [...document.querySelectorAll(DIALOG_SELECTOR)];
      return dialogs.some((dialog) => own === null || !own.contains(dialog));
    };

    const check = async (): Promise<void> => {
      if (cancelled) return;
      if (
        closedVersionsRef.current.has(showPrompt.activeVersion) ||
        readSessionDismissed(showPrompt.activeVersion)
      ) {
        if (openRef.current !== null) {
          openRef.current = null;
          setOpenState(null);
        }
        return;
      }
      if (hasForeignDialog()) {
        // Yield to another modal without marking the release as dismissed.
        if (openRef.current !== null) {
          openRef.current = null;
          setOpenState(null);
        }
        return;
      }
      if (openRef.current !== null) return;
      if (loadedDocs === null) {
        if (fetching) return;
        fetching = true;
        try {
          const docs = await api.readReleaseNotes([showPrompt.activeVersion]);
          if (cancelled) return;
          loadedDocs = docs;
        } catch (error) {
          if (!cancelled) {
            console.warn("[pstack] could not read release notes for upgrade dialog", error);
          }
          fetching = false;
          return;
        }
        fetching = false;
        if (cancelled || hasForeignDialog()) return;
      }
      setOverrideLanguage(null);
      setAckError(null);
      const next: OpenReleaseState = {
        activeVersion: showPrompt.activeVersion,
        fromVersion: showPrompt.fromVersion,
        versions: showPrompt.versions,
        repositoryUrl: snapshot.status?.repositoryUrl ?? "",
        availableVersions,
        initialDocuments: loadedDocs,
      };
      openRef.current = next;
      setOpenState(next);
    };

    const observer = new MutationObserver(() => {
      void check();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["role", "aria-modal"],
    });
    void check();

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [prompt, api, snapshot.status?.availableVersions]);

  const language: ReleaseNotesLanguage = overrideLanguage ?? resolveDefaultLanguage(activeLocale);
  const t = useMemo(() => releaseCatalogT(language), [language]);

  const closeLater = (): void => {
    if (openState === null) return;
    closedVersionsRef.current.add(openState.activeVersion);
    writeSessionDismissed(openState.activeVersion);
    openRef.current = null;
    setOpenState(null);
  };

  const acknowledge = async (): Promise<void> => {
    if (openState === null || ackPending) return;
    setAckPending(true);
    setAckError(null);
    try {
      await api.acknowledgeRelease(openState.activeVersion);
      closedVersionsRef.current.add(openState.activeVersion);
      openRef.current = null;
      setOpenState(null);
    } catch (error) {
      setAckError(describeError(error));
    } finally {
      setAckPending(false);
    }
  };

  if (openState === null) return null;

  const contextHint =
    openState.fromVersion !== null
      ? t("updatedSinceHint", { from: openState.fromVersion })
      : t("updatedToCurrentHint");

  return (
    <Modal
      open
      title={t("dialogTitle")}
      closeLabel={t("close")}
      onClose={closeLater}
      className="pstack-release-modal"
      contentClassName="pstack-release-modal-content"
      footer={
        <div className="pstack-release-footer">
          <a
            className="pstack-release-github-link"
            href={`${openState.repositoryUrl}/releases/tag/v${openState.activeVersion}`}
            target="_blank"
            rel="noreferrer"
          >
            GitHub Releases
          </a>
          <div className="pstack-release-footer-actions">
            <Button variant="outline" onClick={closeLater} disabled={ackPending}>
              {t("later")}
            </Button>
            <Button
              variant="primary"
              data-modal-autofocus
              disabled={ackPending}
              onClick={() => void acknowledge()}
            >
              {t("acknowledge")}
            </Button>
          </div>
        </div>
      }
    >
      <div className="pstack-release-dialog-body">
        {ackError !== null ? (
          <Notice tone="error">{t("ackFailed", { message: ackError })}</Notice>
        ) : null}
        <ReleaseNotesContent
          api={api}
          language={language}
          onLanguageChange={setOverrideLanguage}
          t={t}
          activeVersion={openState.activeVersion}
          availableVersions={snapshot.status?.availableVersions ?? openState.availableVersions}
          initialVersion={openState.activeVersion}
          initialDocuments={openState.initialDocuments}
          skippedVersions={openState.versions.filter((v) => v !== openState.activeVersion)}
          contextHint={contextHint}
        />
      </div>
    </Modal>
  );
}

/** Create the overlay registration disposer owned by `ctx.effect`. */
export function registerReleaseNotesOverlay(
  ctx: Context,
  options: {
    readonly controller: ReleaseController;
    readonly api: ReleaseNotesApi;
    readonly subscribeLocale: (listener: () => void) => () => void;
    readonly getActiveLocale: () => string;
  },
): () => void {
  const injected = {
    controller: options.controller,
    api: options.api,
    subscribeLocale: options.subscribeLocale,
    getActiveLocale: options.getActiveLocale,
  };
  return ctx.slots.inject("shell.overlay", () =>
    ctx.slots.register(
      {
        name: "shell.overlay",
        id: "pstack-release-notes",
        locale: NS.release,
        inject: () => injected,
      },
      ReleaseNotesDialog,
    ),
  );
}
