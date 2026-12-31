/** Bundle configuration page rendered inline in the plugin's Settings tab. */

import { useId, useState, type ReactElement } from "react";
import type { InjectFace, PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-plugin-manager/client";

import { RecommendedPluginsView, type PluginManagerApi } from "./RecommendedPluginsPage.tsx";
import { RoleSettingsView, type RoleSettingsApi } from "./RoleSettingsPage.tsx";
import { GeneralSettingsView, type PotetoSettingsApi } from "./GeneralSettingsPage.tsx";
import {
  MaintenanceSettingsView,
  type MaintenanceSettingsApi,
} from "./MaintenanceSettingsPage.tsx";
import { SegmentedTabs } from "../components/ui.tsx";
import type { PstackTranslations } from "../locales/index.ts";
import { ReleaseNotesTab } from "../release/ReleaseNotesTab.tsx";
import type { ReleaseNotesApi } from "../release/types.ts";

export interface ReleaseNotesLocaleSource {
  readonly subscribeLocale: (listener: () => void) => () => void;
  readonly getActiveLocale: () => string;
}

export interface PstackConfigPageProps {
  readonly roleApi: RoleSettingsApi;
  readonly pluginApi: PluginManagerApi;
  readonly potetoApi: PotetoSettingsApi;
  readonly maintenanceApi: MaintenanceSettingsApi;
  readonly releaseNotes: ReleaseNotesApi;
  readonly releaseLocale: ReleaseNotesLocaleSource;
  readonly translations: PstackTranslations;
}

const CONFIG_TABS = [
  ["general", "tabGeneral"],
  ["plugins", "tabPlugins"],
  ["roles", "tabRoles"],
  ["maintenance", "tabMaintenance"],
  ["release", "tabRelease"],
] as const;
type ConfigTab = (typeof CONFIG_TABS)[number][0];

export type PstackBundleConfigProps = PropsRuntime<"plugins.bundle.config"> &
  InjectFace<PstackConfigPageProps>;

export function PstackConfigPage(props: PstackBundleConfigProps): ReactElement {
  const [tab, setTab] = useState<ConfigTab>("general");
  const [visited, setVisited] = useState<ReadonlySet<ConfigTab>>(
    () => new Set<ConfigTab>(["general"]),
  );
  const tabsId = useId();
  const {
    roleApi,
    pluginApi,
    potetoApi,
    maintenanceApi,
    releaseNotes,
    releaseLocale,
    translations,
  } = props;

  const selectTab = (next: ConfigTab): void => {
    setTab(next);
    setVisited((current) => (current.has(next) ? current : new Set([...current, next])));
  };

  const pages: Record<ConfigTab, ReactElement> = {
    general: <GeneralSettingsView api={potetoApi} translations={translations} />,
    plugins: <RecommendedPluginsView api={pluginApi} translations={translations} />,
    roles: <RoleSettingsView api={roleApi} translations={translations} />,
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

  return (
    <div className="pstack-config-page">
      <SegmentedTabs
        label={translations.config("tabsLabel")}
        value={tab}
        onChange={selectTab}
        items={[tabItem(CONFIG_TABS[0]), ...CONFIG_TABS.slice(1).map(tabItem)]}
      />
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
    </div>
  );
}
