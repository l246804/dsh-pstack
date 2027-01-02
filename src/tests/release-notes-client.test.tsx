// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  DISMISSED_SESSION_PREFIX,
  ReleaseNotesDialog,
  createReleaseController,
} from "../client/release/ReleaseNotesDialog.tsx";
import type { ReleaseNotesApi } from "../client/release/types.ts";
import {
  PstackConfigPage,
  type PstackBundleConfigProps,
} from "../client/pages/PstackConfigPage.tsx";
import { NS } from "../client/locales/namespaces.ts";
import { release } from "../client/locales/release.ts";
import { common } from "../client/locales/common.ts";
import { config } from "../client/locales/config.ts";
import { plugins } from "../client/locales/plugins.ts";
import { poteto } from "../client/locales/poteto.ts";
import { roles } from "../client/locales/roles.ts";
import { DEFAULT_POTETO_CHECKPOINT_PROMPT } from "../poteto/checkpoint-prompt.ts";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-layout/client";
import type { ReleaseNoteDocument, ReleaseStatus } from "../release-notes/wire.ts";

// `@deepseek-ai/dsh-client-ui-primitives/client` is a host ModuleLoader CJS bundle that
// cannot execute in Node. Provide minimal stand-ins for external primitives so the
// tests exercise this plugin's own controller and component behavior.
vi.mock("@deepseek-ai/dsh-client-ui-primitives/client", async () => {
  const React = await import("react");
  const noop = (): null => null;
  return {
    Button: React.forwardRef(function MockButton(props: Record<string, unknown>, ref: unknown) {
      const { variant: _v, size: _s, icon: _i, children, ...rest } = props;
      return React.createElement(
        "button",
        { ...rest, ref, type: "button" },
        children as React.ReactNode,
      );
    }),
    Modal: (props: {
      open: boolean;
      onClose: () => void;
      title: string;
      closeLabel?: string;
      description?: string;
      children?: React.ReactNode;
      footer?: React.ReactNode;
      className?: string;
      contentClassName?: string;
    }) => {
      if (!props.open) return null;
      return React.createElement(
        "div",
        {
          role: "dialog",
          "aria-modal": "true",
          "aria-label": props.title,
          className: props.className,
          tabIndex: -1,
          onKeyDown: (event: { key: string }) => {
            if (event.key === "Escape") props.onClose();
          },
        },
        React.createElement("button", {
          type: "button",
          "aria-label": props.closeLabel ?? "Close",
          onClick: props.onClose,
        }),
        React.createElement("h2", null, props.title),
        props.description !== undefined ? React.createElement("p", null, props.description) : null,
        React.createElement("div", { className: props.contentClassName }, props.children),
        props.footer !== undefined ? React.createElement("div", null, props.footer) : null,
      );
    },
    MarkdownText: (props: { text: string }) =>
      React.createElement(
        "div",
        { className: "mock-markdown", "data-testid": "markdown" },
        props.text,
      ),
    SegmentedTabs: (props: {
      label: string;
      value: string;
      onChange: (next: string) => void;
      items: readonly { value: string; label: React.ReactNode }[];
    }) =>
      React.createElement(
        "div",
        { role: "tablist", "aria-label": props.label },
        props.items.map((item) =>
          React.createElement(
            "button",
            {
              key: item.value,
              type: "button",
              role: "tab",
              "aria-selected": item.value === props.value,
              onClick: () => props.onChange(item.value),
            },
            item.label,
          ),
        ),
      ),
    Tag: (props: { children?: React.ReactNode }) =>
      React.createElement("span", null, props.children),
    StateDot: noop,
    Switch: noop,
    Input: (props: Record<string, unknown>) => React.createElement("input", props),
    Checkbox: noop,
    Toast: noop,
    Tooltip: (props: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, props.children),
    MenuGroup: noop,
    MenuItemButton: noop,
    IconChevronDownOutlineRegular: noop,
    IconInfoOutlineRegular: noop,
    IconArrowBigUpOutlineRegular: noop,
    IconWarningOutlineRegular: noop,
    IconCheckCircleOutlineRegular: noop,
    IconPlusOutlineRegular: noop,
    IconRefreshOutlineRegular: noop,
    IconSettingsOutlineRegular: noop,
    IconUsersOutlineRegular: noop,
    IconSkillOutlineMedium: noop,
    IconSkillOutlineRegular: noop,
    IconSparkleRegular: noop,
    IconWarningTriangleOutlineRegular: noop,
    Menu: (props: {
      open: boolean;
      anchor: React.ReactNode;
      items: readonly { id: string; label: React.ReactNode }[];
      onSelect: (id: string) => void;
    }) =>
      React.createElement(
        "div",
        null,
        props.anchor,
        props.open
          ? React.createElement(
              "div",
              { role: "menu" },
              props.items.map((item) =>
                React.createElement(
                  "button",
                  {
                    key: item.id,
                    type: "button",
                    role: "menuitem",
                    onClick: () => props.onSelect(item.id),
                  },
                  item.label,
                ),
              ),
            )
          : null,
      ),
  };
});

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const EN_070 = `Upgrade from 0.6.x to 0.7.0 with the new Poteto workflow.

### ✨ Added

- **poteto**: Added the bilingual release notes dialog.

### 🛠️ Internal

- **release**: Refactored the release pipeline.

### 💛 Credits

- [@contributor](https://github.com/contributor)
`;

const ZH_070 = `升级到 0.7.0 并体验新的 Poteto 工作流。

### ✨ 新增

- **poteto**：新增双语发布说明弹窗。

### 🛠️ 内部

- **release**：重构发布流水线。

### 💛 鸣谢

- [@contributor](https://github.com/contributor)
`;

const EN_060 = `Minor fixes in 0.6.0.

### 🐛 Fixed

- **ui**: Fixed a focus ring glitch.
`;

const ZH_060 = `0.6.0 的小幅修复。

### 🐛 修复

- **ui**：修复了焦点轮廓显示异常。
`;

const EN_050 = `Release 0.5.0 improvements.

### ✨ Added

- **roles**: Added role budget summaries.
`;

const ZH_050 = `0.5.0 版本改进。

### ✨ 新增

- **roles**：新增角色预算概览。
`;

interface MockApiOptions {
  readonly status?: ReleaseStatus;
  readonly documents?: readonly ReleaseNoteDocument[];
  readonly statusError?: boolean;
  readonly readError?: boolean;
  readonly acknowledgeError?: boolean;
}

function createMockApi(options: MockApiOptions = {}) {
  const defaultStatus: ReleaseStatus = {
    activeVersion: "0.7.0",
    repositoryUrl: "https://github.com/example-owner/dsh-pstack",
    prompt: {
      kind: "show",
      activeVersion: "0.7.0",
      fromVersion: "0.5.0",
      versions: ["0.7.0", "0.6.0"],
    },
    availableVersions: [
      { version: "0.7.0", hasEn: true, hasZh: true, hasUpgrade: false },
      { version: "0.6.0", hasEn: true, hasZh: true, hasUpgrade: false },
      { version: "0.5.0", hasEn: true, hasZh: true, hasUpgrade: false },
    ],
  };
  const defaultDocuments: readonly ReleaseNoteDocument[] = [
    { version: "0.7.0", en: EN_070, zh: ZH_070 },
    { version: "0.6.0", en: EN_060, zh: ZH_060 },
    { version: "0.5.0", en: EN_050, zh: ZH_050 },
  ];

  const getReleaseStatus = vi.fn(async (): Promise<ReleaseStatus> => {
    if (options.statusError) throw new Error("status unavailable");
    return options.status ?? defaultStatus;
  });
  const readReleaseNotes = vi.fn(
    async (versions: readonly string[]): Promise<readonly ReleaseNoteDocument[]> => {
      if (options.readError) throw new Error("read unavailable");
      const source = options.documents ?? defaultDocuments;
      return versions.flatMap((v) => {
        const doc = source.find((entry) => entry.version === v);
        return doc === undefined ? [] : [doc];
      });
    },
  );
  const acknowledgeRelease = vi.fn(async (_version: string): Promise<void> => {
    if (options.acknowledgeError) throw new Error("acknowledge unavailable");
  });

  const api: ReleaseNotesApi = {
    getReleaseStatus,
    readReleaseNotes,
    acknowledgeRelease,
  };

  return { api, getReleaseStatus, readReleaseNotes, acknowledgeRelease };
}

let activeRoot: Root | undefined;
let activeContainer: HTMLElement | undefined;
let mountedDialogs: { remove: () => void }[] = [];

async function flush(times = 4): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function mountIntoContainer(element: React.ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  activeRoot = root;
  activeContainer = host;
  await act(async () => {
    root.render(element);
  });
  return host;
}

function makeLocaleSource(initial = "zh") {
  let active = initial;
  const listeners = new Set<() => void>();
  return {
    getActiveLocale: () => active,
    subscribeLocale: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (next: string) => {
      active = next;
      for (const listener of listeners) listener();
    },
  };
}

function translateRelease(key: string, vars?: Record<string, unknown>): string {
  const template =
    (release.zh as Record<string, string>)[key] ??
    (release.en as Record<string, string>)[key] ??
    key;
  if (vars === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

async function mountReleaseDialog(api: ReleaseNotesApi, initialLocale = "zh") {
  const controller = createReleaseController(api);
  const localeSource = makeLocaleSource(initialLocale);
  const host = await mountIntoContainer(
    <ReleaseNotesDialog
      {...({} as unknown as PropsRuntime<"shell.overlay">)}
      controller={controller}
      api={api}
      subscribeLocale={localeSource.subscribeLocale}
      getActiveLocale={localeSource.getActiveLocale}
      t={translateRelease}
    />,
  );
  void controller;
  await flush();
  return { host, controller, localeSource };
}

function findButtonByText(text: string): HTMLButtonElement {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("button")];
  const match = buttons.find((button) => button.textContent?.trim() === text);
  if (match === undefined) {
    throw new Error(
      `Button not found: "${text}". Available: ${buttons.map((b) => b.textContent?.trim()).join(" | ")}`,
    );
  }
  return match;
}

function dialogsInDocument(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')];
}

beforeEach(() => {
  sessionStorage.clear();
  mountedDialogs = [];
});

function cleanupDialogs(): void {
  for (const dialog of dialogsInDocument()) {
    const layer = dialog.parentElement;
    if (layer !== null && layer.getAttribute("role") === "presentation") {
      layer.remove();
    } else {
      dialog.remove();
    }
  }
}

afterEach(async () => {
  await act(async () => {
    activeRoot?.unmount();
  });
  activeRoot = undefined;
  activeContainer?.remove();
  activeContainer = undefined;
  for (const el of mountedDialogs) el.remove();
  mountedDialogs = [];
  cleanupDialogs();
  document.body.innerHTML = "";
});

describe("release notes upgrade dialog", () => {
  it("opens automatically on prompt.kind='show' and renders notes content", async () => {
    const { api } = createMockApi();
    await mountReleaseDialog(api, "zh");

    const dialogs = dialogsInDocument();
    expect(dialogs).toHaveLength(1);
    const dialog = dialogs[0]!;
    expect(dialog.getAttribute("aria-label")).toBe("发布说明");
    expect(dialog.textContent).toContain("自 v0.5.0 更新");
    expect(dialog.querySelector(".pstack-release-version-title")?.textContent).toBe("v0.7.0");
    // Merged mode and full-context notices are gone; only current version is rendered.
    expect(dialog.textContent).not.toContain("按版本查看");
    expect(dialog.textContent).not.toContain("合并视图");
    expect(dialog.textContent).not.toContain("修复了焦点轮廓显示异常");
    expect(dialog.textContent).toContain("新增双语发布说明弹窗。");
    // Full sections (including Internal and Credits) render directly in single-version view.
    expect(dialog.textContent).toContain("重构发布流水线。");

    const github = dialog.querySelector<HTMLAnchorElement>('a[href*="releases/tag/v0.7.0"]');
    expect(github?.getAttribute("href")).toBe(
      "https://github.com/example-owner/dsh-pstack/releases/tag/v0.7.0",
    );
    expect(github?.getAttribute("target")).toBe("_blank");
  });

  it("defaults to Chinese when active='zh', switches to English without calling setLocale", async () => {
    const setLocale = vi.fn();
    const { api } = createMockApi();
    const { localeSource } = await mountReleaseDialog(api, "zh");

    expect(dialogsInDocument()[0]!.textContent).toContain("新增双语发布说明弹窗。");

    await act(async () => {
      findButtonByText("English").click();
    });
    expect(dialogsInDocument()[0]!.textContent).toContain(
      "Added the bilingual release notes dialog.",
    );
    expect(dialogsInDocument()[0]!.getAttribute("aria-label")).toBe("Release notes");
    expect(dialogsInDocument()[0]!.textContent).toContain("Updated from v0.5.0");

    await act(async () => {
      findButtonByText("中文").click();
    });
    expect(dialogsInDocument()[0]!.textContent).toContain("新增双语发布说明弹窗。");

    expect(localeSource.getActiveLocale()).toBe("zh");
    expect(setLocale).not.toHaveBeenCalled();
  });

  it("Later dismisses for the session, writes sessionStorage, and does not acknowledge", async () => {
    const { api, acknowledgeRelease } = createMockApi();
    const { controller } = await mountReleaseDialog(api, "zh");

    expect(dialogsInDocument()).toHaveLength(1);
    await act(async () => {
      findButtonByText("稍后再看").click();
    });

    expect(dialogsInDocument()).toHaveLength(0);
    expect(acknowledgeRelease).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(`${DISMISSED_SESSION_PREFIX}0.7.0`)).toBe("1");

    await act(async () => {
      await controller.refresh();
    });
    await flush();
    expect(dialogsInDocument()).toHaveLength(0);
  });

  it("treats X / close button as Later dismissal (session dismissal, no ack)", async () => {
    const { api, acknowledgeRelease } = createMockApi();
    await mountReleaseDialog(api, "zh");

    expect(dialogsInDocument()).toHaveLength(1);
    const closeButton = document.querySelector<HTMLButtonElement>('button[aria-label="关闭"]');
    expect(closeButton).not.toBeNull();
    await act(async () => {
      closeButton!.click();
    });

    expect(dialogsInDocument()).toHaveLength(0);
    expect(acknowledgeRelease).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(`${DISMISSED_SESSION_PREFIX}0.7.0`)).toBe("1");
  });

  it("Got it calls acknowledgeRelease({ version }) and closes; failure keeps dialog open", async () => {
    const failing = createMockApi({ acknowledgeError: true });
    await mountReleaseDialog(failing.api, "zh");

    await act(async () => {
      findButtonByText("知道了").click();
    });
    await flush();
    expect(failing.acknowledgeRelease).toHaveBeenCalledWith("0.7.0");
    expect(dialogsInDocument()).toHaveLength(1);
    expect(dialogsInDocument()[0]!.textContent).toContain("acknowledge unavailable");

    await act(async () => {
      activeRoot?.unmount();
    });
    activeRoot = undefined;
    activeContainer?.remove();
    activeContainer = undefined;
    cleanupDialogs();
    await flush();

    const succeeding = createMockApi();
    await mountReleaseDialog(succeeding.api, "zh");
    expect(dialogsInDocument()).toHaveLength(1);
    await act(async () => {
      findButtonByText("知道了").click();
    });
    await flush();
    expect(succeeding.acknowledgeRelease).toHaveBeenCalledWith("0.7.0");
    expect(dialogsInDocument()).toHaveLength(0);
  });

  it("waits for another open modal to close before showing, using MutationObserver", async () => {
    const foreign = document.createElement("div");
    foreign.setAttribute("role", "dialog");
    foreign.setAttribute("aria-modal", "true");
    foreign.textContent = "Foreign modal";
    document.body.append(foreign);
    mountedDialogs.push(foreign);

    const { api } = createMockApi();
    await mountReleaseDialog(api, "zh");

    expect(foreign.isConnected).toBe(true);
    expect(dialogsInDocument()).toHaveLength(1); // Only the foreign modal itself.
    expect(dialogsInDocument()[0]).toBe(foreign);

    await act(async () => {
      foreign.remove();
    });
    await flush(8);

    expect(dialogsInDocument()).toHaveLength(1);
    expect(dialogsInDocument()[0]!.getAttribute("aria-label")).toBe("发布说明");
  });

  it("renders one version, switches via the chevron menu, and hides the upgrade hint on older versions", async () => {
    const { api } = createMockApi();
    const statusWithSkippedUpgrade: ReleaseStatus = {
      activeVersion: "0.7.0",
      repositoryUrl: "https://github.com/example-owner/dsh-pstack",
      prompt: {
        kind: "show",
        activeVersion: "0.7.0",
        fromVersion: "0.5.0",
        versions: ["0.7.0", "0.6.0"],
      },
      availableVersions: [
        { version: "0.7.0", hasEn: true, hasZh: true, hasUpgrade: false },
        { version: "0.6.0", hasEn: true, hasZh: true, hasUpgrade: true },
        { version: "0.5.0", hasEn: true, hasZh: true, hasUpgrade: false },
      ],
    };
    api.getReleaseStatus = async () => statusWithSkippedUpgrade;
    await mountReleaseDialog(api, "zh");

    const dialog = () => dialogsInDocument()[0]!;
    expect(dialog().textContent).toContain("新增双语发布说明弹窗。");
    expect(dialog().textContent).not.toContain("修复了焦点轮廓显示异常。");
    // The whole archived document reaches MarkdownText as one block: no section split,
    // no heading rewrite.
    const markdownBlocks = dialog().querySelectorAll('[data-testid="markdown"]');
    expect(markdownBlocks).toHaveLength(1);
    expect(markdownBlocks[0]!.textContent).toBe(ZH_070);
    expect(dialog().textContent).toContain("自 v0.5.0 更新");
    expect(dialog().querySelector(".pstack-release-context-hint")?.textContent).toBe(
      "自 v0.5.0 更新",
    );

    const selectButton = dialog().querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]');
    expect(selectButton).not.toBeNull();
    expect(selectButton!.getAttribute("aria-label")).toBe("切换发布说明版本");
    await act(async () => {
      selectButton!.click();
    });
    // Skipped intermediate 0.6.0 has upgrade items -> shows "需迁移"; fromVersion 0.5.0 does not.
    const menuText = [...document.querySelectorAll('[role="menuitem"]')]
      .map((el) => el.textContent || "")
      .join(" | ");
    expect(menuText).toContain("v0.6.0需迁移");
    expect(menuText).not.toContain("v0.5.0需迁移");

    const option060 = [
      ...document.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'),
    ].find((button) => button.textContent?.includes("0.6.0"));
    expect(option060).toBeDefined();
    await act(async () => {
      option060!.click();
    });
    expect(dialog().querySelector(".pstack-release-version-title")?.textContent).toBe("v0.6.0");
    expect(dialog().textContent).toContain("0.6.0 的小幅修复。");
    // Upgrade context hint only describes the current running release, not a historical selection.
    expect(dialog().querySelector(".pstack-release-context-hint")).toBeNull();
  });

  it("stays silent and closed when status or readReleaseNotes fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const failingRead = createMockApi({ readError: true });
      await mountReleaseDialog(failingRead.api, "zh");
      await flush();
      expect(dialogsInDocument()).toHaveLength(0);
      expect(warn).toHaveBeenCalled();

      await act(async () => {
        activeRoot?.unmount();
      });
      activeRoot = undefined;
      activeContainer?.remove();
      activeContainer = undefined;
      cleanupDialogs();
      await flush();

      const failingStatus = createMockApi({ statusError: true });
      await mountReleaseDialog(failingStatus.api, "zh");
      await flush();
      expect(dialogsInDocument()).toHaveLength(0);
    } finally {
      warn.mockRestore();
    }
  });

  it("ignores none and baseline prompts", async () => {
    for (const kind of ["none", "baseline"] as const) {
      const { api } = createMockApi({
        status: {
          activeVersion: "0.7.0",
          repositoryUrl: "https://github.com/example-owner/dsh-pstack",
          prompt: kind === "baseline" ? { kind: "baseline", version: "0.7.0" } : { kind: "none" },
          availableVersions: [{ version: "0.7.0", hasEn: true, hasZh: true, hasUpgrade: false }],
        },
      });
      await mountReleaseDialog(api, "zh");
      expect(dialogsInDocument()).toHaveLength(0);
      await act(async () => {
        activeRoot?.unmount();
      });
      activeRoot = undefined;
    }
  });

  it("falls back to the other language with a notice when preferred language is missing", async () => {
    const { api } = createMockApi({
      documents: [{ version: "0.7.0", en: EN_070, zh: null }],
    });
    await mountReleaseDialog(api, "zh");
    const dialog = dialogsInDocument()[0]!;
    expect(dialog.textContent).toContain("该版本暂无中文说明，当前显示英文");
    expect(dialog.textContent).toContain("Added the bilingual release notes dialog.");
  });
});

describe("PstackConfigPage release notes tab", () => {
  function makeTranslations(): PstackBundleConfigProps["translations"] {
    return {
      common: ((key: string, vars?: Record<string, string | number>) => {
        const template = (common.zh as Record<string, string>)[key] ?? key;
        return vars === undefined
          ? template
          : template.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m));
      }) as PstackBundleConfigProps["translations"]["common"],
      config: ((key: string, vars?: Record<string, string | number>) => {
        const template = (config.zh as Record<string, string>)[key] ?? key;
        return vars === undefined
          ? template
          : template.replace(/\{(\w+)\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m));
      }) as PstackBundleConfigProps["translations"]["config"],
      plugins: (key: keyof typeof plugins.zh) => plugins.zh[key],
      roles: (key: keyof typeof roles.zh) => roles.zh[key],
      poteto: (key: keyof typeof poteto.zh) => poteto.zh[key],
    };
  }

  it("renders the 发布说明 tab inline without a dialog (single version, icon switcher, language button)", async () => {
    const { api, getReleaseStatus } = createMockApi();
    const localeSource = makeLocaleSource("zh");

    await mountIntoContainer(
      <PstackConfigPage
        {...({} as unknown as PropsRuntime<"plugins.bundle.config">)}
        roleApi={
          {
            status: async () => ({ roles: [], path: "", exists: false, raw: "" }),
            catalogue: async () => ({ ok: true, providers: [] }),
            save: async () => ({ ok: true }),
            saveMany: async () => [],
            budget: async () => ({ ok: true }),
          } as unknown as PstackBundleConfigProps["roleApi"]
        }
        pluginApi={
          {
            listBundles: async () => [],
            setBundleEnabled: async () => ({ ok: true }),
          } as unknown as PstackBundleConfigProps["pluginApi"]
        }
        potetoApi={
          {
            readDefault: async () => true,
            writeDefault: async () => null,
            readAgentTeamDefault: async () => false,
            writeAgentTeamDefault: async () => null,
            readSubagentModelRestriction: async () => false,
            writeSubagentModelRestriction: async () => null,
            readCheckpoint: async () => ({}),
            writeCheckpoint: async () => null,
            readCheckpointPrompt: async () => DEFAULT_POTETO_CHECKPOINT_PROMPT,
            writeCheckpointPrompt: async () => null,
          } as unknown as PstackBundleConfigProps["potetoApi"]
        }
        maintenanceApi={
          {
            scan: async () => ({ sessions: [] }),
            queue: async () => ({ queued: 0 }),
          } as unknown as PstackBundleConfigProps["maintenanceApi"]
        }
        releaseNotes={api}
        releaseLocale={localeSource}
        translations={makeTranslations()}
      />,
    );
    await flush();

    expect(document.querySelector('[role="dialog"]')).toBeNull();

    // Lazy: tab content is not fetched while the user is on General.
    expect(getReleaseStatus).not.toHaveBeenCalled();

    const tab = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
      (button) => button.textContent?.trim() === "发布说明",
    );
    expect(tab).toBeDefined();
    expect(NS.release).toBe("pstack.release");

    await act(async () => {
      tab!.click();
    });
    await flush(6);

    expect(getReleaseStatus).toHaveBeenCalledTimes(1);
    const activePanel = [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')].find(
      (panel) => !panel.hidden && panel.textContent !== "",
    );
    expect(activePanel).toBeDefined();
    expect(activePanel!.querySelector(".pstack-release-version-title")?.textContent).toBe("v0.7.0");
    expect(activePanel!.querySelector(".pstack-release-context-hint")).toBeNull();
    expect(activePanel!.textContent).toContain("新增双语发布说明弹窗。");
    expect(activePanel!.textContent).toContain("重构发布流水线。");
    expect(activePanel!.textContent).not.toContain("合并最近版本");

    await act(async () => {
      activePanel!.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click();
    });
    const option060 = [...document.querySelectorAll('[role="menuitem"]')].find((el) =>
      el.textContent?.includes("0.6.0"),
    ) as HTMLButtonElement;
    await act(async () => {
      option060.click();
    });
    await flush();
    expect(activePanel!.querySelector(".pstack-release-version-title")?.textContent).toBe("v0.6.0");
    expect(activePanel!.textContent).toContain("修复了焦点轮廓显示异常。");
  });
});
