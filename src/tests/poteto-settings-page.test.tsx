// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

// `@deepseek-ai/dsh-client-ui-primitives/client` is a host ModuleLoader CJS bundle that
// cannot execute in Node. Provide minimal stand-ins so the test exercises this plugin's
// own settings page behavior.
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
    Input: (props: Record<string, unknown>) => React.createElement("input", props),
    Switch: noop,
    StateDot: noop,
    SegmentedTabs: noop,
    Menu: noop,
    IconChevronDownOutlineRegular: noop,
    IconBranchOutlineRegular: noop,
    IconCheckCircleOutlineRegular: noop,
    IconInfoOutlineRegular: noop,
    IconPlusOutlineRegular: noop,
    IconRefreshOutlineRegular: noop,
    IconSaveOutlineRegular: noop,
    IconSearchOutlineRegular: noop,
    IconTerminalOutlineRegular: noop,
    IconTrashOutlineRegular: noop,
    IconWarningTriangleOutlineRegular: noop,
  };
});

import {
  GeneralSettingsView,
  type PotetoSettingsApi,
} from "../client/pages/GeneralSettingsPage.tsx";
import { common } from "../client/locales/common.ts";
import { config } from "../client/locales/config.ts";
import { plugins } from "../client/locales/plugins.ts";
import { poteto } from "../client/locales/poteto.ts";
import { roles } from "../client/locales/roles.ts";
import type { PstackTranslations } from "../client/locales/index.ts";
import {
  DEFAULT_POTETO_CHECKPOINT_PROMPT,
  POTETO_CHECKPOINT_PROMPT_MAXIMUM,
} from "../poteto/checkpoint-prompt.ts";
import { DEFAULT_POTETO_CHECKPOINT_SETTINGS } from "../poteto/checkpoint-settings.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function translate<Key extends string>(catalog: Record<Key, string>) {
  return (key: Key, vars?: Record<string, string | number>): string => {
    const template = catalog[key];
    return vars === undefined
      ? template
      : template.replace(/\{(\w+)\}/g, (match, name: string) =>
          name in vars ? String(vars[name]) : match,
        );
  };
}

const translations: PstackTranslations = {
  common: translate(common.en),
  config: translate(config.en),
  plugins: translate(plugins.en),
  roles: translate(roles.en),
  poteto: translate(poteto.en),
};

function createApi(overrides: Partial<PotetoSettingsApi> = {}) {
  const writes: string[] = [];
  const api: PotetoSettingsApi = {
    readDefault: async () => false,
    writeDefault: async () => null,
    readAgentTeamDefault: async () => false,
    writeAgentTeamDefault: async () => null,
    readSubagentModelRestriction: async () => false,
    writeSubagentModelRestriction: async () => null,
    readCheckpoint: async () => DEFAULT_POTETO_CHECKPOINT_SETTINGS,
    writeCheckpoint: async () => null,
    readCheckpointPrompt: async () => "Custom checkpoint reminder.",
    writeCheckpointPrompt: async (prompt) => {
      writes.push(prompt);
      return null;
    },
    ...overrides,
  };
  return { api, writes };
}

let root: Root | undefined;
let host: HTMLElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
});

async function flush(times = 4): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function mount(api: PotetoSettingsApi): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(<GeneralSettingsView api={api} translations={translations} />);
  });
  await flush();
  return host;
}

function textareaOf(view: HTMLElement): HTMLTextAreaElement {
  const textarea = view.querySelector("textarea");
  if (textarea === null) throw new Error("prompt textarea missing");
  return textarea;
}

function buttonByText(view: HTMLElement, text: string): HTMLButtonElement {
  const button = [...view.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  if (button === undefined) throw new Error(`button "${text}" missing`);
  return button;
}

function typeInto(element: HTMLTextAreaElement, value: string): void {
  // React tracks the node value, so set it through the prototype setter before
  // dispatching the input event it listens for.
  const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value") as
    | { readonly set?: (this: HTMLTextAreaElement, value: string) => void }
    | undefined;
  descriptor?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click();
  });
  await flush();
}

describe("General settings checkpoint prompt", () => {
  it("loads the saved prompt into a multi-line field", async () => {
    const { api } = createApi();
    const view = await mount(api);
    const textarea = textareaOf(view);
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea.value).toBe("Custom checkpoint reminder.");
    expect(textarea.getAttribute("aria-label")).toBe(poteto.en.checkpointPromptLabel);
  });

  it("saves an edited prompt", async () => {
    const { api, writes } = createApi();
    const view = await mount(api);
    await act(async () => {
      typeInto(textareaOf(view), "  Updated reminder text.  ");
    });
    await click(buttonByText(view, common.en.save));
    expect(writes).toEqual(["Updated reminder text."]);
    expect(textareaOf(view).value).toBe("Updated reminder text.");
  });

  it("restores the default prompt and saves it", async () => {
    const { api, writes } = createApi();
    const view = await mount(api);
    await click(buttonByText(view, poteto.en.checkpointPromptRestore));
    expect(textareaOf(view).value).toBe(DEFAULT_POTETO_CHECKPOINT_PROMPT);
    expect(writes).toEqual([DEFAULT_POTETO_CHECKPOINT_PROMPT]);
  });

  it("rejects blank and oversized prompts before saving", async () => {
    const { api, writes } = createApi();
    const view = await mount(api);
    await act(async () => {
      typeInto(textareaOf(view), "   ");
    });
    await click(buttonByText(view, common.en.save));
    expect(writes).toEqual([]);
    expect(view.querySelector('[role="alert"]')?.textContent).toContain(
      `at most ${POTETO_CHECKPOINT_PROMPT_MAXIMUM} characters`,
    );

    await act(async () => {
      typeInto(textareaOf(view), "x".repeat(POTETO_CHECKPOINT_PROMPT_MAXIMUM + 1));
    });
    await click(buttonByText(view, common.en.save));
    expect(writes).toEqual([]);
    expect(view.querySelector('[role="alert"]')?.textContent).toContain(
      `at most ${POTETO_CHECKPOINT_PROMPT_MAXIMUM} characters`,
    );
  });

  it("shows a write failure and keeps the edited prompt", async () => {
    const { api, writes } = createApi({
      writeCheckpointPrompt: async (prompt) => {
        writes.push(prompt);
        return "disk full";
      },
    });
    const view = await mount(api);
    await act(async () => {
      typeInto(textareaOf(view), "Updated reminder text.");
    });
    await click(buttonByText(view, common.en.save));
    expect(writes).toEqual(["Updated reminder text."]);
    expect(view.querySelector('[role="alert"]')?.textContent).toBe("disk full");
    expect(textareaOf(view).value).toBe("Updated reminder text.");
  });
});
