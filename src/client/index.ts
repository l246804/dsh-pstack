/** Browser entry for dsh-pstack: the bundle configuration page and conversation controls. */

import { ICON_SYMBOLS } from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { Context } from "@deepseek-ai/cordis";
import type { ClientRemote, RemoteResult } from "@deepseek-ai/dsh-api-remotes/client";
import type {} from "@deepseek-ai/dsh-client-locale/client";
import type {} from "@deepseek-ai/dsh-client-ui-conversation/client";
import type {} from "@deepseek-ai/dsh-client-ui-model-selection/client";
import type { ShortcutCommand, ShortcutCommandId } from "@deepseek-ai/dsh-client-shortcuts/client";
import type {} from "@deepseek-ai/dsh-client-ui-renderer/client";
import type {} from "@deepseek-ai/dsh-client-ui-settings/client";
import type {} from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-plugin-manager/client";
import type {} from "@deepseek-ai/dsh-client-ui-layout/client";
import type {} from "@deepseek-ai/dsh-client-connection/client";
import type {} from "@deepseek-ai/dsh-plugin-manager/types";

import { pstackClientRemote } from "../shared/remote.ts";
import type { PstackReleaseNotesNamespace } from "../release-notes/remote.ts";
import type { PstackRolesNamespace } from "../roles/role-remote.ts";
import { type PstackPotetoMaintenanceNamespace } from "../poteto/maintenance-remote.ts";
import { type PstackPotetoModeNamespace } from "../poteto/remote.ts";
import { PstackConfigPage } from "./pages/PstackConfigPage.tsx";
import { PotetoModeToggle } from "./components/PotetoModeToggle.tsx";
import { publishPotetoMode } from "./lib/poteto-mode.ts";
import css from "./lib/styles.css?inline";
import { PotetoModeBadge } from "./components/PotetoModeBadge.tsx";
import { PotetoModeIndicator } from "./components/PotetoModeIndicator.tsx";
import { ManualSkillPicker } from "./components/ManualSkillPicker.tsx";
import { showToast } from "./lib/toast.ts";
import { NS, catalogs } from "./locales/index.ts";
import type { PluginManagerApi } from "./pages/RecommendedPluginsPage.tsx";
import type { RoleSettingsApi } from "./pages/RoleSettingsPage.tsx";
import type { PotetoSettingsApi } from "./pages/GeneralSettingsPage.tsx";
import type { MaintenanceSettingsApi } from "./pages/MaintenanceSettingsPage.tsx";
import {
  createReleaseController,
  registerReleaseNotesOverlay,
} from "./release/ReleaseNotesDialog.tsx";
import type { ReleaseNotesApi } from "./release/types.ts";

// The mask reads alpha only; black makes the stroke opaque without a CSS color context.
const sparkleMask = `url("data:image/svg+xml,${encodeURIComponent(
  ICON_SYMBOLS["dsw-icon-sparkle-regular"].replaceAll("currentColor", "black"),
)}")`;
const cssText = css.replace("__PSTACK_SPARKLE_MASK__", () => sparkleMask);

export const stylesheets = {
  "styles.css": { text: () => cssText },
};

/** Browser services this plugin needs. `remote:pluginManager` stays optional, so roles load without it. */
export const inject = ["remote", "slots", "locale"];

/**
 * Build a stable API whose methods resolve the manager at call time.
 *
 * The plugin-manager Remote namespace can arrive before or after this plugin's
 * `apply`, so it must not be captured once here. A missing manager fails only the
 * recommendation tab when it is used, and a later arrival recovers on refresh.
 */
function createPluginManagerApi(
  getPluginManager: () => ClientRemote["pluginManager"] | undefined,
  managerUnavailable: () => string,
): PluginManagerApi {
  const manager = (): ClientRemote["pluginManager"] => {
    const value = getPluginManager();
    if (value === undefined) throw new Error(managerUnavailable());
    return value;
  };
  return {
    listBundles: async () => unwrap(await manager().listBundles({})),
    setBundleEnabled: async (name, enabled) =>
      unwrap(await manager().setBundleEnabled(name, enabled)),
  };
}

export async function apply(ctx: Context): Promise<() => Promise<void>> {
  const disposeRemote = await ctx.remote.$mount(pstackClientRemote);
  ctx.effect(() => ctx.locale.register(NS.common, catalogs.common), "pstack-config.locale.common");
  ctx.effect(() => ctx.locale.register(NS.config, catalogs.config), "pstack-config.locale.config");
  ctx.effect(
    () => ctx.locale.register(NS.plugins, catalogs.plugins),
    "pstack-config.locale.plugins",
  );
  ctx.effect(() => ctx.locale.register(NS.roles, catalogs.roles), "pstack-config.locale.roles");
  ctx.effect(() => ctx.locale.register(NS.poteto, catalogs.poteto), "pstack-config.locale.poteto");
  ctx.effect(() => ctx.locale.register(NS.skills, catalogs.skills), "pstack-skills.locale");
  ctx.effect(
    () => ctx.locale.register(NS.release, catalogs.release),
    "pstack-config.locale.release",
  );
  ctx.slots.inject("conversation.input.left", () =>
    ctx.slots.register(
      { name: "conversation.input.left", id: "pstack-skills", locale: NS.skills },
      ManualSkillPicker,
    ),
  );
  const commonT = ctx.locale.bind(NS.common);
  const pluginsT = ctx.locale.bind(NS.plugins);

  let pluginManager: ClientRemote["pluginManager"] | undefined;
  ctx.inject(["remote:pluginManager"], (scope: Context) => {
    pluginManager = scope.remote.pluginManager;
    return () => {
      pluginManager = undefined;
    };
  });
  const pluginApi = createPluginManagerApi(
    () => pluginManager,
    () => pluginsT("managerUnavailable"),
  );

  type PotetoRemote = PstackPotetoModeNamespace["pstackPotetoMode"];
  let potetoApi: PotetoRemote | undefined;
  let maintenanceRemote: PstackPotetoMaintenanceNamespace["pstackPotetoMaintenance"] | undefined;
  const readPoteto = async <Value>(
    read: (remote: PotetoRemote) => Promise<RemoteResult<Value>>,
  ): Promise<Value> => {
    if (potetoApi === undefined) throw new Error(commonT("notAvailable"));
    return unwrap(await read(potetoApi));
  };
  const writePoteto = async (
    write: (remote: PotetoRemote) => Promise<RemoteResult<unknown>>,
  ): Promise<string | null> => {
    if (potetoApi === undefined) return commonT("notAvailable");
    const result = await write(potetoApi);
    return result.ok ? null : result.error.message;
  };
  const potetoSettingsApi: PotetoSettingsApi = {
    readDefault: async () => (await readPoteto((remote) => remote.getDefault())).enabled,
    writeDefault: (enabled) => writePoteto((remote) => remote.setDefault(enabled)),
    readAgentTeamDefault: async () =>
      (await readPoteto((remote) => remote.getAgentTeamDefault())).enabled,
    writeAgentTeamDefault: (enabled) =>
      writePoteto((remote) => remote.setAgentTeamDefault(enabled)),
    readSubagentModelRestriction: async () =>
      (await readPoteto((remote) => remote.getSubagentModelRestrictionDefault())).enabled,
    writeSubagentModelRestriction: (enabled) =>
      writePoteto((remote) => remote.setSubagentModelRestrictionDefault(enabled)),
    readCheckpoint: () => readPoteto((remote) => remote.getCheckpointSettings()),
    writeCheckpoint: (settings) => writePoteto((remote) => remote.setCheckpointSettings(settings)),
    readCheckpointPrompt: async () =>
      (await readPoteto((remote) => remote.getCheckpointPrompt())).prompt,
    writeCheckpointPrompt: (prompt) => writePoteto((remote) => remote.setCheckpointPrompt(prompt)),
  };

  const maintenanceApi: MaintenanceSettingsApi = {
    scan: async () => {
      if (maintenanceRemote === undefined) throw new Error(commonT("notAvailable"));
      return unwrap(await maintenanceRemote.scanLegacySessions());
    },
    queue: async (sessionIds) => {
      if (maintenanceRemote === undefined) throw new Error(commonT("notAvailable"));
      return unwrap(await maintenanceRemote.queueLegacyRepair(sessionIds));
    },
  };

  const showRepairOutcome = (
    outcome: { readonly repaired: number; readonly failed: readonly unknown[] } | null,
  ): void => {
    if (outcome === null) return;
    const t = ctx.locale.bind(NS.config);
    if (outcome.failed.length === 0) {
      showToast({
        tone: "success",
        text: t("maintenanceRepairSuccess", { count: outcome.repaired }),
      });
      return;
    }
    showToast({
      tone: outcome.repaired === 0 ? "error" : "warn",
      text: t("maintenanceRepairPartial", {
        repaired: outcome.repaired,
        failed: outcome.failed.length,
      }),
    });
  };

  const togglePoteto = async (sessionId: string): Promise<void> => {
    const t = ctx.locale.bind(NS.poteto);
    if (potetoApi === undefined) {
      showToast({ tone: "error", text: t("failed", { message: commonT("notAvailable") }) });
      return;
    }
    const current = await potetoApi.status(sessionId);
    if (!current.ok) {
      showToast({ tone: "error", text: t("failed", { message: current.error.message }) });
      return;
    }
    const enabled = !current.value.enabled;
    const result = await potetoApi.setEnabled(sessionId, enabled);
    if (!result.ok) {
      showToast({ tone: "error", text: t("failed", { message: result.error.message }) });
      return;
    }
    publishPotetoMode(sessionId, enabled);
    showToast({
      tone: enabled ? "success" : "neutral",
      text: t(enabled ? "enabledNotice" : "disabledNotice"),
    });
  };

  ctx.inject(["shortcuts"], (scope: Context) => {
    const command: ShortcutCommand = {
      id: "pstack.poteto.toggle" as ShortcutCommandId,
      label: () => ctx.locale.bind(NS.poteto)("shortcutLabel"),
      aliases: ["poteto", "poteto workflow"],
      defaults: {},
      regions: ["page", "editable", "terminal"],
      modals: [],
      resolve: ({ target, modal }) => {
        if (modal !== null || target === null) return { status: "pass" };
        const occurrence = target.closest<HTMLElement>("[data-conversation-session]");
        const sessionId = occurrence?.dataset.conversationSession;
        if (sessionId === undefined) return { status: "pass" };
        return {
          status: "handled",
          run: () => {
            void togglePoteto(sessionId);
          },
        };
      },
    };
    ctx.effect(() => scope.shortcuts.register(command), "pstack.poteto.shortcut");
  });

  // `$mount` above installs the namespace, so its dependency is declared only now.
  // Injecting before the await would resolve against a namespace that does not exist yet.
  type ReleaseRemote = PstackReleaseNotesNamespace["pstackReleaseNotes"];
  let releaseRemote: ReleaseRemote | undefined;
  ctx.inject(["remote:pstackReleaseNotes"], (scope: Context) => {
    releaseRemote = (scope.remote as ClientRemote & PstackReleaseNotesNamespace).pstackReleaseNotes;
    return () => {
      releaseRemote = undefined;
    };
  });
  const readReleaseRemote = (): ReleaseRemote => {
    if (releaseRemote === undefined) throw new Error(commonT("notAvailable"));
    return releaseRemote;
  };
  const releaseNotesApi: ReleaseNotesApi = {
    getReleaseStatus: async () => unwrap(await readReleaseRemote().getReleaseStatus()),
    readReleaseNotes: async (versions) =>
      unwrap(await readReleaseRemote().readReleaseNotes({ versions })),
    acknowledgeRelease: async (version) => {
      unwrap(await readReleaseRemote().acknowledgeRelease({ version }));
    },
  };
  const releaseLocale = {
    subscribeLocale: (listener: () => void) => ctx.locale.subscribe(listener),
    getActiveLocale: () => ctx.locale.getLocale().active,
  };
  const releaseController = createReleaseController(releaseNotesApi, (onInvalidate) => {
    const disposePlugin = ctx.remote.$on("plugin-manager/changed", () => onInvalidate());
    const disposeConnection = ctx.on("connection/reset", () => onInvalidate());
    return () => {
      disposePlugin();
      disposeConnection();
    };
  });
  ctx.effect(() => {
    const disposeInvalidations = releaseController.bindInvalidations();
    void releaseController.refresh();
    return () => {
      disposeInvalidations();
      releaseController.dispose();
    };
  }, "pstack.release.controller");
  ctx.effect(
    () =>
      registerReleaseNotesOverlay(ctx, {
        controller: releaseController,
        api: releaseNotesApi,
        ...releaseLocale,
      }),
    "pstack.release.overlay",
  );

  ctx.inject(["remote:pstackRoles"], (scope: Context) => {
    const pstack = (scope.remote as ClientRemote & PstackRolesNamespace).pstackRoles;
    if (pstack === undefined) return;

    const roleApi: RoleSettingsApi = {
      status: async () => unwrap(await pstack.status()),
      catalogue: async (signal) => unwrap(await pstack.catalogue(signal)),
      save: async (request, signal) => unwrap(await pstack.save(request, signal)),
      saveMany: async (requests, signal) => unwrap(await pstack.saveMany(requests, signal)),
      budget: async (request, signal) => unwrap(await pstack.budget(request, signal)),
    };
    const translations = {
      common: ctx.locale.bind(NS.common),
      config: ctx.locale.bind(NS.config),
      plugins: ctx.locale.bind(NS.plugins),
      roles: ctx.locale.bind(NS.roles),
      poteto: ctx.locale.bind(NS.poteto),
    };
    const configPageProps = {
      roleApi,
      pluginApi,
      potetoApi: potetoSettingsApi,
      maintenanceApi,
      translations,
      releaseNotes: releaseNotesApi,
      releaseLocale,
    };
    scope.slots.inject("plugins.bundle.config", () =>
      scope.slots.register(
        {
          name: "plugins.bundle.config",
          key: "dsh-pstack",
          inject: () => configPageProps,
        },
        PstackConfigPage,
      ),
    );
  });

  ctx.inject(["remote:pstackPotetoMode"], (scope: Context) => {
    potetoApi = (scope.remote as ClientRemote & PstackPotetoModeNamespace).pstackPotetoMode;
    return () => {
      potetoApi = undefined;
    };
  });
  ctx.inject(["remote:pstackPotetoMaintenance"], (scope: Context) => {
    maintenanceRemote = (scope.remote as ClientRemote & PstackPotetoMaintenanceNamespace)
      .pstackPotetoMaintenance;
    void maintenanceRemote.consumeLegacyRepairResult().then(
      (result) => {
        if (result.ok) showRepairOutcome(result.value);
      },
      (reason: unknown) => {
        console.warn("[pstack] could not read the maintenance repair result", reason);
      },
    );
    return () => {
      maintenanceRemote = undefined;
    };
  });
  const injectProps = (sessionId: string) => ({
    sessionId,
    // Rejection leaves the toggle's projection value intact.
    readMode: async () => (await readPoteto((remote) => remote.status(sessionId))).enabled,
    selectMode: (enabled: boolean) =>
      writePoteto((remote) => remote.setEnabled(sessionId, enabled)),
  });
  const modelOptionsSlot = "conversation.input.model.options" as const;
  ctx.slots.inject(modelOptionsSlot, () =>
    ctx.slots.register(
      {
        name: modelOptionsSlot,
        id: "pstack-poteto-mode",
        locale: NS.poteto,
        inject: (sessionId: string) => injectProps(sessionId),
      },
      PotetoModeToggle,
    ),
  );
  ctx.slots.inject("conversation.input.right", () =>
    ctx.slots.register(
      {
        name: "conversation.input.right",
        id: "pstack-poteto-indicator",
        locale: NS.poteto,
        inject: (sessionId: string) => injectProps(sessionId),
      },
      PotetoModeIndicator,
    ),
  );
  ctx.slots.inject("conversation.session.header.actions", () =>
    ctx.slots.register(
      {
        name: "conversation.session.header.actions",
        id: "pstack-poteto-badge",
        order: -5,
        locale: NS.poteto,
        inject: (sessionId: string) => injectProps(sessionId),
      },
      PotetoModeBadge,
    ),
  );

  return disposeRemote;
}

function unwrap<T>(result: RemoteResult<T>): T {
  if (!result.ok) throw result.error;
  return result.value;
}
