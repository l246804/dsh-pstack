/** Single-version release-notes reader shared by the upgrade dialog and the settings page. */

import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  Button,
  IconArrowBigUpOutlineRegular,
  IconCheckCircleOutlineRegular,
  IconChevronDownOutlineRegular,
  IconPlusOutlineRegular,
  IconRefreshOutlineRegular,
  IconSettingsOutlineRegular,
  IconUsersOutlineRegular,
  IconWarningTriangleOutlineRegular,
  MarkdownText,
  Menu,
  Tag,
} from "@deepseek-ai/dsh-client-ui-primitives/client";

import {
  SECTION_LABELS,
  parseReleaseNotes,
  type ReleaseNotesLanguage,
  type SectionId,
} from "../../release-notes/format.ts";
import type { ReleaseNoteDocument, ReleaseVersionSummary } from "../../release-notes/wire.ts";
import { describeError } from "../../lib/errors.ts";
import { Loading, Notice } from "../components/ui.tsx";
import { release } from "../locales/release.ts";
import type { ReleaseKey } from "../locales/release.ts";
import type { Translate } from "../locales/index.ts";
import { otherLanguage, type ReleaseNotesApi } from "./types.ts";

type ReleaseTranslate = Translate<ReleaseKey>;

interface ReleaseNotesContentProps {
  readonly api: ReleaseNotesApi;
  readonly language: ReleaseNotesLanguage;
  readonly onLanguageChange: (language: ReleaseNotesLanguage) => void;
  readonly t: ReleaseTranslate;
  /** Running plugin version and known archived versions from the caller (optional). */
  readonly activeVersion?: string;
  readonly availableVersions?: readonly ReleaseVersionSummary[];
  /** Version shown initially (defaults to activeVersion, then the newest available version). */
  readonly initialVersion?: string;
  /** Preloaded documents seeded into the cache (avoids a loading flash for the initial version). */
  readonly initialDocuments?: readonly ReleaseNoteDocument[];
  /** Versions that were skipped by a cross-version upgrade, to badge them in the version menu. */
  readonly skippedVersions?: readonly string[];
  /** Localized hint shown after the version switcher (e.g. "自 v0.6.1 更新"), hidden on historical versions. */
  readonly contextHint?: string;
}

export function releaseCatalogT(language: ReleaseNotesLanguage): ReleaseTranslate {
  return (key, vars) => {
    const template: string = release[language][key] ?? key;
    if (vars === undefined) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in vars ? String(vars[name]) : match,
    );
  };
}

const SECTION_ICONS = {
  upgrade: IconArrowBigUpOutlineRegular,
  added: IconPlusOutlineRegular,
  changed: IconRefreshOutlineRegular,
  fixed: IconCheckCircleOutlineRegular,
  internal: IconSettingsOutlineRegular,
  credits: IconUsersOutlineRegular,
} as const;

function SectionTitle({
  id,
  language,
}: {
  readonly id: SectionId;
  readonly language: ReleaseNotesLanguage;
}): ReactElement {
  const Icon = SECTION_ICONS[id];
  return (
    <span className="pstack-release-heading-inner">
      <Icon size={15} />
      <span>{SECTION_LABELS[language][id]}</span>
    </span>
  );
}

function pickDocumentText(
  document: ReleaseNoteDocument,
  preferred: ReleaseNotesLanguage,
): { readonly text: string; readonly language: ReleaseNotesLanguage } | null {
  const primary = document[preferred];
  if (primary !== null && primary.trim() !== "") {
    return { text: primary, language: preferred };
  }
  const fallback = document[otherLanguage(preferred)];
  if (fallback !== null && fallback.trim() !== "") {
    return { text: fallback, language: otherLanguage(preferred) };
  }
  return null;
}

interface ListState {
  readonly status: "loading" | "ready" | "error";
  readonly availableVersions: readonly ReleaseVersionSummary[];
  readonly activeVersion: string | undefined;
  readonly message?: string;
}

export function ReleaseNotesContent(props: ReleaseNotesContentProps): ReactElement {
  const {
    api,
    language,
    onLanguageChange,
    t,
    activeVersion,
    availableVersions,
    initialVersion,
    initialDocuments,
    skippedVersions,
    contextHint,
  } = props;

  const [chosenVersion, setChosenVersion] = useState<string | undefined>(initialVersion);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [docsByVersion, setDocsByVersion] = useState<ReadonlyMap<string, ReleaseNoteDocument>>(
    () => new Map((initialDocuments ?? []).map((doc) => [doc.version, doc])),
  );
  const docsRef = useRef(docsByVersion);
  docsRef.current = docsByVersion;
  const [list, setList] = useState<ListState>(() =>
    activeVersion !== undefined && availableVersions !== undefined
      ? { status: "ready", activeVersion, availableVersions }
      : { status: "loading", availableVersions: [], activeVersion: undefined },
  );

  useEffect(() => {
    if (activeVersion !== undefined && availableVersions !== undefined) {
      setList({ status: "ready", activeVersion, availableVersions });
      return;
    }
    let cancelled = false;
    setList({ status: "loading", availableVersions: [], activeVersion: undefined });
    void (async () => {
      try {
        const status = await api.getReleaseStatus();
        if (!cancelled) {
          setList({
            status: "ready",
            activeVersion: status.activeVersion,
            availableVersions: status.availableVersions,
          });
        }
      } catch (error) {
        if (!cancelled) {
          setList({
            status: "error",
            availableVersions: [],
            activeVersion: undefined,
            message: describeError(error),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, activeVersion, availableVersions, reloadToken]);

  const versionList = list.availableVersions;
  const currentVersion = list.activeVersion;

  const selectedVersion = useMemo(() => {
    const versions = versionList.map((entry) => entry.version);
    for (const candidate of [chosenVersion, initialVersion, currentVersion, versions[0]]) {
      if (candidate !== undefined && versions.includes(candidate)) return candidate;
    }
    return undefined;
  }, [chosenVersion, initialVersion, currentVersion, versionList]);

  // Lazily fetch the selected version's documents (cached for later switches).
  useEffect(() => {
    if (selectedVersion === undefined || docsRef.current.has(selectedVersion)) return;
    let cancelled = false;
    void (async () => {
      try {
        const docs = await api.readReleaseNotes([selectedVersion]);
        if (cancelled) return;
        setDocsByVersion((prev) => {
          const next = new Map(prev);
          for (const doc of docs) next.set(doc.version, doc);
          return next;
        });
      } catch (error) {
        if (!cancelled) {
          setList((prev) => ({
            ...prev,
            status: "error",
            message: describeError(error),
          }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, selectedVersion, reloadToken]);

  const labels = useMemo(
    () => ({
      code: {
        copyLabel: t("copyCode"),
        copiedLabel: t("copiedCode"),
        toolbarLabels: {
          codeLabel: t("codeBlock"),
          wrapLabel: t("wrapCode"),
          unwrapLabel: t("unwrapCode"),
        },
      },
      footnotes: t("footnotes"),
    }),
    [t],
  );

  const doc = selectedVersion !== undefined ? docsByVersion.get(selectedVersion) : undefined;
  const picked = doc !== undefined ? pickDocumentText(doc, language) : null;
  const isCurrentVersion =
    selectedVersion !== undefined &&
    currentVersion !== undefined &&
    selectedVersion === currentVersion;
  const showContextHint = isCurrentVersion && contextHint !== undefined && contextHint !== "";

  const menuEntries = versionList.map((entry) => {
    const isCurrent = entry.version === currentVersion;
    const showMigrationTag = entry.hasUpgrade && skippedVersions?.includes(entry.version) === true;
    const label: ReactNode = (
      <span className="pstack-release-menu-row">
        <span>v{entry.version}</span>
        <span className="pstack-release-menu-tags">
          {showMigrationTag ? (
            <span className="pstack-release-menu-migration">
              <IconWarningTriangleOutlineRegular size={12} />
              {t("menuNeedsMigration")}
            </span>
          ) : null}
          {isCurrent ? <Tag tone="neutral">{t("currentVersionTag")}</Tag> : null}
        </span>
      </span>
    );
    return { id: entry.version, label };
  });

  const selectVersion = (next: string): void => {
    setMenuOpen(false);
    setChosenVersion(next);
  };

  const triggerLabel = selectedVersion !== undefined ? `v${selectedVersion}` : "—";

  let body: ReactNode;
  if (
    list.status === "loading" ||
    (list.status === "ready" && selectedVersion !== undefined && doc === undefined)
  ) {
    body = (
      <Loading>
        <span>{t("loading")}</span>
      </Loading>
    );
  } else if (list.status === "error") {
    body = (
      <div className="pstack-release-error">
        <Notice tone="error">{t("loadFailed", { message: list.message ?? "" })}</Notice>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setDocsByVersion(new Map());
            setReloadToken((n) => n + 1);
          }}
        >
          {t("retry")}
        </Button>
      </div>
    );
  } else if (picked === null || selectedVersion === undefined) {
    body = <p className="pstack-release-empty">{t("emptyList")}</p>;
  } else {
    const parsed = parseReleaseNotes(picked.text, picked.language);
    body = (
      <>
        {picked.language !== language ? (
          <p className="pstack-release-fallback" role="status">
            {language === "zh" ? t("fallbackMissingZh") : t("fallbackMissingEn")}
          </p>
        ) : null}
        <div className="pstack-release-markdown">
          {parsed.lead !== "" ? <MarkdownText text={parsed.lead} labels={labels} omitHtml /> : null}
          {parsed.sections.map((section) => (
            <section key={section.id} className="pstack-release-section">
              <h3 className="pstack-release-section-title">
                <SectionTitle id={section.id} language={picked.language} />
              </h3>
              <MarkdownText text={section.body} labels={labels} omitHtml />
            </section>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="pstack-release">
      <div className="pstack-release-toolbar">
        <div className="pstack-release-version-bar">
          {versionList.length > 1 ? (
            <Menu
              open={menuOpen}
              portal
              autoFocus
              minWidthFromAnchor={false}
              selectedId={selectedVersion}
              items={menuEntries.map(({ id, label }) => ({ id, label }))}
              anchor={
                <Button
                  variant="outline"
                  className="pstack-release-version-trigger"
                  aria-label={t("versionSwitchLabel")}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  <span className="pstack-release-version-title">{triggerLabel}</span>
                  <IconChevronDownOutlineRegular size={16} />
                </Button>
              }
              onClose={() => setMenuOpen(false)}
              onSelect={selectVersion}
            />
          ) : (
            <span className="pstack-release-version-title">{triggerLabel}</span>
          )}
          {showContextHint ? (
            <span className="pstack-release-context-hint">{contextHint}</span>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="pstack-release-lang-toggle"
          aria-label={language === "zh" ? t("langEnglishHint") : t("langZhHint")}
          title={language === "zh" ? t("langEnglishHint") : t("langZhHint")}
          onClick={() => onLanguageChange(otherLanguage(language))}
        >
          {language === "zh" ? "English" : "中文"}
        </Button>
      </div>
      <div className="pstack-release-body">{body}</div>
    </div>
  );
}
