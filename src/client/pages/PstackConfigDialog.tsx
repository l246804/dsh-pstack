/** Plugin-detail action and configuration dialog for dsh-pstack. */

import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-plugin-manager/client";
import { focusWithoutRing, Modal } from "@deepseek-ai/dsh-client-ui-primitives/client";

import { IconSettings } from "../components/icons.tsx";
import { RecommendedPluginsView, type PluginManagerApi } from "./RecommendedPluginsPage.tsx";
import { RoleSettingsView, type RoleSettingsApi } from "./RoleSettingsPage.tsx";
import { GeneralSettingsView, type PotetoSettingsApi } from "./GeneralSettingsPage.tsx";
import {
  MaintenanceSettingsView,
  type MaintenanceSettingsApi,
} from "./MaintenanceSettingsPage.tsx";
import { Button, SegmentedTabs, Spinner } from "../components/ui.tsx";
import { useDiscardConfirm } from "../components/DiscardConfirmation.tsx";
import type { PstackTranslations } from "../locales/index.ts";
import { resolveDialogClose, type SettingsCloseHandle } from "./settings-close.ts";
import { ReleaseNotesTab } from "../release/ReleaseNotesTab.tsx";
import type { ReleaseNotesApi } from "../release/types.ts";

export interface ReleaseNotesLocaleSource {
  readonly subscribeLocale: (listener: () => void) => () => void;
  readonly getActiveLocale: () => string;
}

export interface PstackConfigDialogProps {
  readonly roleApi: RoleSettingsApi;
  readonly pluginApi: PluginManagerApi;
  readonly potetoApi: PotetoSettingsApi;
  readonly maintenanceApi: MaintenanceSettingsApi;
  readonly releaseNotes: ReleaseNotesApi;
  readonly releaseLocale: ReleaseNotesLocaleSource;
  readonly translations: PstackTranslations;
  readonly onClose: () => void;
}

const CONFIG_TABS = [
  ["general", "tabGeneral"],
  ["plugins", "tabPlugins"],
  ["roles", "tabRoles"],
  ["maintenance", "tabMaintenance"],
  ["release", "tabRelease"],
] as const;
type ConfigTab = (typeof CONFIG_TABS)[number][0];

export function PstackConfigDialog(props: PstackConfigDialogProps): ReactElement | null {
  const [tab, setTab] = useState<ConfigTab>("general");
  const [visited, setVisited] = useState<ReadonlySet<ConfigTab>>(
    () => new Set<ConfigTab>(["general"]),
  );
  const generalSettings = useRef<SettingsCloseHandle>(null);
  const roleSettings = useRef<SettingsCloseHandle>(null);
  const closing = useRef(false);
  const [waitingForSave, setWaitingForSave] = useState(false);
  const tabsId = useId();
  const {
    roleApi,
    pluginApi,
    potetoApi,
    maintenanceApi,
    releaseNotes,
    releaseLocale,
    translations,
    onClose,
  } = props;

  const { request: requestDiscard, dialog: discardDialog } = useDiscardConfirm(translations);

  const requestClose = async (): Promise<void> => {
    if (closing.current) return;
    closing.current = true;
    try {
      const general = generalSettings.current?.prepareToClose();
      const roles = roleSettings.current?.prepareToClose();
      if (general instanceof Promise || roles instanceof Promise) setWaitingForSave(true);
      const [generalOutcome, rolesOutcome] = await Promise.all([general, roles]);
      const decision = resolveDialogClose(generalOutcome, rolesOutcome);
      if (decision.action === "keep-open") setTab(decision.tab);
      else if (decision.action === "discard") requestDiscard(onClose);
      else onClose();
    } finally {
      closing.current = false;
      setWaitingForSave(false);
    }
  };

  const selectTab = (next: ConfigTab): void => {
    setTab(next);
    setVisited((current) => (current.has(next) ? current : new Set([...current, next])));
  };

  const pages: Record<ConfigTab, ReactElement> = {
    general: (
      <GeneralSettingsView ref={generalSettings} api={potetoApi} translations={translations} />
    ),
    plugins: <RecommendedPluginsView api={pluginApi} translations={translations} />,
    roles: <RoleSettingsView ref={roleSettings} api={roleApi} translations={translations} />,
    maintenance: <MaintenanceSettingsView api={maintenanceApi} translations={translations} />,
    release: (
      <ReleaseNotesTab
        api={releaseNotes}
        subscribeLocale={releaseLocale.subscribeLocale}
        getActiveLocale={releaseLocale.getActiveLocale}
      />
    ),
  };

  const tabItem = ([value, label]: (typeof CONFIG_TABS)[number]) => ({
    value,
    label: translations.config(label),
    id: `${tabsId}-${value}`,
    panelId: `${tabsId}-${value}-panel`,
  });

  if (typeof document === "undefined") return null;

  return (
    <Modal
      open
      title={translations.config("dialogTitle")}
      closeLabel={translations.common("close")}
      onClose={() => void requestClose()}
      className="pstack-config-modal"
      contentClassName="pstack-modal-content"
      footer={
        waitingForSave ? (
          <div className="pstack-row" role="status">
            <Spinner />
            {translations.common("saving")}
          </div>
        ) : undefined
      }
    >
      <SegmentedTabs
        label={translations.config("tabsLabel")}
        value={tab}
        onChange={selectTab}
        items={[tabItem(CONFIG_TABS[0]), ...CONFIG_TABS.slice(1).map(tabItem)]}
      />
      <main
        className={
          tab === "release" ? "pstack-body pstack-release-host" : "pstack-body pstack-scroll"
        }
        inert={waitingForSave}
      >
        {CONFIG_TABS.map(([value]) => (
          <div
            key={value}
            hidden={tab !== value}
            id={`${tabsId}-${value}-panel`}
            role="tabpanel"
            aria-labelledby={`${tabsId}-${value}`}
          >
            {visited.has(value) ? pages[value] : null}
          </div>
        ))}
      </main>
      {discardDialog}
    </Modal>
  );
}

/** Create the action component registered into `plugins.detail.actions`. */
export function createPstackConfigAction(
  roleApi: RoleSettingsApi,
  pluginApi: PluginManagerApi,
  potetoApi: PotetoSettingsApi,
  maintenanceApi: MaintenanceSettingsApi,
  translations: PstackTranslations,
  releaseNotes: ReleaseNotesApi,
  releaseLocale: ReleaseNotesLocaleSource,
): (props: PropsRuntime<"plugins.detail.actions">) => ReactElement | null {
  return function PstackConfigAction(
    props: PropsRuntime<"plugins.detail.actions">,
  ): ReactElement | null {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
      if (open) return;
      const trigger = triggerRef.current;
      triggerRef.current = null;
      // Discard closes both modals; the inner Modal's return target unmounts with the outer one.
      if (trigger !== null) focusWithoutRing(trigger);
    }, [open]);

    if (props.subject.kind !== "bundle" || props.subject.pkg.name !== "dsh-pstack") return null;
    return (
      <>
        <Button
          variant="outline"
          size="sm"
          icon={<IconSettings size={13} />}
          onClick={(event) => {
            triggerRef.current = event.currentTarget;
            setOpen(true);
          }}
        >
          {translations.config("configureAction")}
        </Button>
        {open ? (
          <PstackConfigDialog
            roleApi={roleApi}
            pluginApi={pluginApi}
            potetoApi={potetoApi}
            maintenanceApi={maintenanceApi}
            releaseNotes={releaseNotes}
            releaseLocale={releaseLocale}
            translations={translations}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </>
    );
  };
}
