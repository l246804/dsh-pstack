// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { publishPotetoMode, usePotetoMode } from "../client/lib/poteto-mode.ts";
import type { PotetoModeView } from "../poteto/projection.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
});

function probe(sessionId: string) {
  const pending = Promise.withResolvers<boolean>();
  const readMode = () => pending.promise;
  const modes: (boolean | undefined)[] = [];
  const supports: boolean[] = [];
  function Probe({ projected }: { projected: PotetoModeView | undefined }) {
    const { mode, supported } = usePotetoMode(sessionId, readMode, projected);
    useEffect(() => {
      modes.push(mode);
      supports.push(supported);
    }, [mode, supported]);
    return null;
  }
  const container = createRoot(document.createElement("div"));
  root = container;
  return {
    modes,
    supports,
    render: (projected?: PotetoModeView) =>
      act(async () => container.render(<Probe projected={projected} />)),
    resolve: (enabled: boolean) => act(async () => pending.resolve(enabled)),
  };
}

describe("Poteto mode state", () => {
  it("masks a live selection under an unsupported preset and restores it on return", async () => {
    const { modes, render, resolve } = probe("switch");
    await render({ supported: true, enabled: false });
    await act(async () => publishPotetoMode("switch", true));
    await render({ supported: false, enabled: false });
    await resolve(true);
    expect(modes).toEqual([false, true, false]);
    await render({ supported: true, enabled: false });
    expect(modes.at(-1)).toBe(true);
  });

  it("uses the last successful toggle on first paint when reopening the menu", async () => {
    publishPotetoMode("reopen", false);
    const { modes, render, resolve } = probe("reopen");
    await render({ supported: true, enabled: true });
    await resolve(false);
    expect(modes).toEqual([false]);
  });

  it("reuses the latest status read on first paint when the menu remounts", async () => {
    const first = probe("status-reopen");
    await first.render({ supported: true, enabled: true });
    await first.resolve(false);
    await act(async () => root?.unmount());
    root = undefined;
    const second = probe("status-reopen");
    await second.render({ supported: true, enabled: true });
    await second.resolve(false);
    expect(second.modes[0]).toBe(false);
  });

  it("keeps a newer successful toggle when an older status request resolves", async () => {
    const { modes, render, resolve } = probe("delayed");
    await render();
    await act(async () => publishPotetoMode("delayed", true));
    await resolve(false);
    expect(modes).toEqual([undefined, true]);
  });

  it("accepts the initial status when only another session changes", async () => {
    const { modes, render, resolve } = probe("current");
    await render();
    await act(async () => publishPotetoMode("other", true));
    await resolve(false);
    expect(modes).toEqual([undefined, false]);
  });

  it("reports an unsupported preset so the toggle can be disabled", async () => {
    const { supports, render } = probe("unsupported");
    await render({ supported: false, enabled: false });
    expect(supports).toEqual([false]);
  });
});
