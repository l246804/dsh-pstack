// @vitest-environment happy-dom
import { act, type ComponentProps, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { catalogs, type PstackTranslations } from "../client/locales/index.ts";
import {
  PstackConfigDialog,
  type PstackConfigDialogProps,
} from "../client/pages/PstackConfigDialog.tsx";
import { DEFAULT_POTETO_CHECKPOINT_SETTINGS } from "../poteto/checkpoint-settings.ts";
import type { RoleFileSnapshot, SaveRoleResult } from "../roles/role-wire.ts";

vi.mock("@deepseek-ai/dsh-client-ui-primitives/client", () => ({
  Button: ({
    variant: _variant,
    size: _size,
    icon: _icon,
    ...props
  }: ComponentProps<"button"> & Record<string, unknown>) => <button {...props} />,
  Input: "input",
  Modal: ({
    title,
    closeLabel,
    onClose,
    children,
    footer,
  }: {
    title: string;
    closeLabel: string;
    onClose: () => void;
    children: ReactNode;
    footer?: ReactNode;
  }) => (
    <section role="dialog" aria-label={title}>
      <button aria-label={closeLabel} onClick={onClose} />
      {children}
      {footer}
    </section>
  ),
  SegmentedTabs: ({
    items,
    value,
    onChange,
  }: {
    items: readonly { value: string; label: string; id: string; panelId: string }[];
    value: string;
    onChange: (value: string) => void;
  }) =>
    items.map((item) => (
      <button
        key={item.value}
        id={item.id}
        role="tab"
        aria-controls={item.panelId}
        aria-selected={item.value === value}
        onClick={() => onChange(item.value)}
      >
        {item.label}
      </button>
    )),
  Switch: ({
    checked,
    disabled,
    label,
    onChange,
  }: {
    checked: boolean;
    disabled: boolean;
    label: string;
    onChange: (next: boolean) => void;
  }) => (
    <button
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  ),
  Tag: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  IconChevronDownOutlineRegular: () => null,
  IconInfoOutlineRegular: () => null,
  IconPlusOutlineRegular: () => null,
  IconRefreshOutlineRegular: () => null,
  IconSaveOutlineRegular: () => null,
  IconWarningTriangleOutlineRegular: () => null,
  Menu: ({ anchor }: { anchor: ReactNode }) => anchor,
  StateDot: () => null,
}));

vi.mock("../client/lib/toast.ts", () => ({ showToast: vi.fn() }));

function translate<Key extends string>(catalogue: Record<Key, string>) {
  return (key: Key, vars?: Record<string, string | number>): string =>
    catalogue[key].replace(/\{(\w+)\}/g, (token, name: string) => String(vars?.[name] ?? token));
}

const translations: PstackTranslations = {
  common: translate(catalogs.common.en),
  config: translate(catalogs.config.en),
  plugins: translate(catalogs.plugins.en),
  roles: translate(catalogs.roles.en),
  poteto: translate(catalogs.poteto.en),
};

const initialSnapshot: RoleFileSnapshot = {
  status: "loaded",
  path: "models.json",
  canSave: true,
  issues: [],
  roles: ["bug-fix", "perf-issue"].map((key) => ({
    key,
    shape: "single",
    configured: true,
    routes: [{ kind: "inherit", alias: "auto" }],
    issues: [],
  })),
};
const savedFirstRole: RoleFileSnapshot = {
  ...initialSnapshot,
  roles: initialSnapshot.roles.map((role) =>
    role.key === "bug-fix" ? { ...role, configured: false, routes: [] } : role,
  ),
};

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root | undefined;
let host: HTMLDivElement | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  host = undefined;
  root = undefined;
});

async function mount({
  roleApi,
  potetoApi,
}: {
  roleApi?: Partial<PstackConfigDialogProps["roleApi"]>;
  potetoApi?: Partial<PstackConfigDialogProps["potetoApi"]>;
}) {
  const onClose = vi.fn();
  const container = document.createElement("div");
  host = container;
  document.body.append(container);
  const mounted = createRoot(container);
  root = mounted;
  await act(async () =>
    mounted.render(
      <PstackConfigDialog
        translations={translations}
        onClose={onClose}
        roleApi={{
          status: async () => initialSnapshot,
          catalogue: async () => ({ providers: [] }),
          save: async () => ({ ok: true, snapshot: savedFirstRole }),
          saveMany: async () => [],
          budget: async () => ({ ok: true, snapshot: savedFirstRole }),
          ...roleApi,
        }}
        potetoApi={{
          readDefault: async () => false,
          readAgentTeamDefault: async () => false,
          readSubagentModelRestriction: async () => false,
          readCheckpoint: async () => DEFAULT_POTETO_CHECKPOINT_SETTINGS,
          writeDefault: async () => null,
          writeAgentTeamDefault: async () => null,
          writeSubagentModelRestriction: async () => null,
          writeCheckpoint: async () => null,
          ...potetoApi,
        }}
        pluginApi={{ listBundles: async () => [], setBundleEnabled: vi.fn() }}
        maintenanceApi={{ scan: vi.fn(), queue: vi.fn() }}
      />,
    ),
  );
  return { container, onClose };
}

async function click(element: HTMLElement | undefined | null) {
  expect(element).toBeTruthy();
  await act(async () => element!.click());
}

function button(container: ParentNode, text: string) {
  return [...container.querySelectorAll("button")].find((element) => element.textContent === text);
}

function close(container: ParentNode) {
  return click(container.querySelector<HTMLButtonElement>('button[aria-label="Close"]'));
}

function roleCards(container: ParentNode) {
  return [...container.querySelectorAll<HTMLElement>("section.pstack-card")];
}

describe("closing settings during a save", () => {
  it("keeps a panel element for every tab so each tab references a mounted panel", async () => {
    const { container } = await mount({});
    const tabs = [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs).toHaveLength(4);
    for (const tab of tabs) {
      const panelId = tab.getAttribute("aria-controls");
      expect(panelId).toBeTruthy();
      expect(document.getElementById(panelId!)).not.toBeNull();
    }
  });

  it.each([null, "settings write failed"])("waits for a switch save (%s)", async (failure) => {
    const write = Promise.withResolvers<string | null>();
    const { container, onClose } = await mount({
      potetoApi: { writeDefault: () => write.promise },
    });
    await click(container.querySelector<HTMLElement>('[role="switch"]'));
    await close(container);
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Saving…");
    await act(async () => write.resolve(failure));
    expect(container.querySelector('[role="status"]')).toBeNull();
    if (failure === null) {
      expect(onClose).toHaveBeenCalledOnce();
    } else {
      expect(onClose).not.toHaveBeenCalled();
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(failure);
    }
  });

  it("waits for the checkpoint save triggered by closing a focused input", async () => {
    const write = Promise.withResolvers<string | null>();
    const writeCheckpoint = vi.fn(() => write.promise);
    const { container, onClose } = await mount({ potetoApi: { writeCheckpoint } });
    const field = container.querySelector<HTMLInputElement>('input[type="number"]')!;
    await act(async () => {
      field.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "60");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await close(container);
    expect(writeCheckpoint).toHaveBeenCalledWith({
      ...DEFAULT_POTETO_CHECKPOINT_SETTINGS,
      contextPercent: 60,
    });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => write.resolve(null));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([false, true])(
    "checks remaining drafts after a single role save (%s)",
    async (otherDraft) => {
      const write = Promise.withResolvers<SaveRoleResult>();
      const { container, onClose } = await mount({ roleApi: { save: () => write.promise } });
      await click(button(container, "Role models"));
      const [first, second] = roleCards(container);
      await click(button(first!, "Clear"));
      if (otherDraft) await click(button(second!, "Clear"));
      await click(button(first!, "Save"));
      await close(container);
      expect(onClose).not.toHaveBeenCalled();
      expect(container.querySelector('[aria-label="Unsaved changes"]')).toBeNull();
      await act(async () => write.resolve({ ok: true, snapshot: savedFirstRole }));
      if (otherDraft) {
        expect(onClose).not.toHaveBeenCalled();
        expect(container.querySelector('[aria-label="Unsaved changes"]')).not.toBeNull();
      } else {
        expect(onClose).toHaveBeenCalledOnce();
      }
    },
  );

  it("returns to the failed role after a partially successful batch", async () => {
    const write = Promise.withResolvers<SaveRoleResult[]>();
    const { container, onClose } = await mount({ roleApi: { saveMany: () => write.promise } });
    await click(button(container, "Role models"));
    await click(button(container, "Clear all"));
    await click(button(container, translations.roles("saveAllCount", { count: 2 })));
    await click(button(container, "General"));
    await close(container);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () =>
      write.resolve([
        { ok: true, snapshot: savedFirstRole },
        { ok: false, reason: "role write failed" },
      ]),
    );
    expect(onClose).not.toHaveBeenCalled();
    const [saved, failed] = roleCards(container);
    expect(failed?.closest('[role="tabpanel"]')?.hasAttribute("hidden")).toBe(false);
    expect(failed?.textContent).toContain("role write failed");
    expect(failed?.dataset["dirty"]).toBe("true");
    expect(saved?.dataset["dirty"]).toBeUndefined();
  });
});
