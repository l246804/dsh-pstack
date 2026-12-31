// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";

import { PotetoModeIndicator } from "../client/components/PotetoModeIndicator.tsx";
import { publishPotetoMode } from "../client/lib/poteto-mode.ts";
import { poteto } from "../client/locales/poteto.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
type UseProjection = PropsRuntime<"conversation.input.right">["useProjection"];

let root: Root | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
});

async function mountIndicator(sessionId: string, projectedEnabled: boolean) {
  const host = document.createElement("div");
  const pending = Promise.withResolvers<boolean>();
  root = createRoot(host);
  const render = (enabled: boolean) =>
    act(async () => {
      root?.render(
        <PotetoModeIndicator
          sessionId={sessionId}
          readMode={() => pending.promise}
          useProjection={
            ((key: string) =>
              key === "potetoMode" ? { supported: true, enabled } : undefined) as UseProjection
          }
          t={(key) => poteto.zh[key]}
        />,
      );
    });
  await render(projectedEnabled);
  return { host, render };
}

describe("Poteto mode indicator", () => {
  it("marks the composer with an announced status while the workflow is on", async () => {
    const { host } = await mountIndicator("indicator-on", true);
    const indicator = host.querySelector(".pstack-poteto-indicator");
    expect(indicator?.getAttribute("role")).toBe("status");
    expect(indicator?.textContent).toBe(poteto.zh.enabledLabel);
  });

  it("stays absent while the workflow is off", async () => {
    const { host } = await mountIndicator("indicator-off", false);
    expect(host.querySelector(".pstack-poteto-indicator")).toBeNull();
  });

  it("follows live switch changes without remounting", async () => {
    const { host } = await mountIndicator("indicator-live", false);
    expect(host.querySelector(".pstack-poteto-indicator")).toBeNull();
    await act(async () => publishPotetoMode("indicator-live", true));
    expect(host.querySelector(".pstack-poteto-indicator")?.textContent).toBe(
      poteto.zh.enabledLabel,
    );
    await act(async () => publishPotetoMode("indicator-live", false));
    expect(host.querySelector(".pstack-poteto-indicator")).toBeNull();
  });
});
