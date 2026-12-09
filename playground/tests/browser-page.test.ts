import { Window } from "happy-dom";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { openPage, selectPreset, sendPrompt, startSession } from "../runner/browser/page.ts";
import type { BrowserSession } from "../runner/browser/session.ts";

const windows: Window[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(windows.splice(0).map((window) => window.happyDOM.close()));
});

function page(onOpen: (window: Window) => void, onWait: (window: Window) => void = () => {}) {
  const window = new Window();
  windows.push(window);
  let now = 0;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const session: BrowserSession = {
    raw: () => "",
    open: () => {
      onOpen(window);
      return "";
    },
    wait: (value) => {
      now += Number(value);
      onWait(window);
      return "";
    },
    eval: <T>(expression: string): T => window.eval(expression) as T,
    click: (selector) => {
      const element = window.document.querySelector(selector);
      if (!element) throw new Error(`no element matches ${selector}`);
      (element as InstanceType<Window["HTMLElement"]>).click();
      return "";
    },
    keyboardType: () => "",
    press: () => "",
    setViewport: () => "",
    screenshot: () => "",
    close: () => {},
  };
  return { session, window, elapsed: () => now };
}

describe("DSH page readiness", () => {
  it("continues immediately when the composer is already available", () => {
    const fixture = page((window) => {
      window.document.body.innerHTML = '<div data-composer-input="true"></div>';
    });
    openPage(fixture.session, "http://worker");
    expect(fixture.elapsed()).toBe(0);
  });

  it("waits for the preview notice, dismisses it, then waits for the composer", () => {
    let waits = 0;
    let dismissed = false;
    const fixture = page(
      () => {},
      (window) => {
        waits += 1;
        if (waits === 2) {
          window.document.body.innerHTML = "<p>预览版说明</p><button>继续</button>";
          window.document.querySelector("button")!.addEventListener("click", () => {
            dismissed = true;
            window.document.body.innerHTML = "";
          });
        }
        if (dismissed) window.document.body.innerHTML = '<div data-composer-input="true"></div>';
      },
    );
    openPage(fixture.session, "http://worker");
    expect(dismissed).toBe(true);
    expect(fixture.window.document.querySelector("[data-composer-input]")).not.toBeNull();
    expect(fixture.elapsed()).toBeLessThan(1000);
  });

  it("reports a page that never becomes ready instead of continuing blindly", () => {
    const fixture = page((window) => {
      window.document.body.textContent = "Loading";
    });
    expect(() => openPage(fixture.session, "http://worker")).toThrow(
      "DSH page did not become ready",
    );
    expect(fixture.elapsed()).toBe(15_000);
  });

  it("starts a session in the selected workspace without opening its actions menu", () => {
    const fixture = page(() => {});
    fixture.window.document.body.innerHTML = `
      <div data-row-key="workspace:first">first<button>actions</button><button aria-keyshortcuts="N">new</button></div>
      <div data-row-key="workspace:chosen">chosen<button>actions</button><button aria-keyshortcuts="N">new</button></div>
      <button>新会话</button>`;
    const clicked: string[] = [];
    for (const button of fixture.window.document.querySelectorAll("button")) {
      button.addEventListener("click", () =>
        clicked.push(`${button.parentElement?.getAttribute("data-row-key")}:${button.textContent}`),
      );
    }
    startSession(fixture.session, "chosen");
    expect(clicked).toEqual(["workspace:chosen:new"]);
  });
});

/**
 * Mirrors the adapted page. The preset seat has its own slot outside the composer card and
 * opens a menu portalled to the body. The dsh-pstack skills trigger sits inside the card as
 * a label-less menu button. This fixture also gives the skills menu a "标准模式" item, so a
 * lookup that is not anchored to the preset trigger clicks the wrong option.
 */
function presetPage(setsSeatLabel = true) {
  const fixture = page(() => {});
  const { document } = fixture.window;
  document.body.innerHTML = `
    <div data-composer-card="true">
      <span style="anchor-name: --dsh-menu-trigger-skills;">
        <button id="skills" aria-haspopup="menu" aria-expanded="false">PStack 技能</button>
      </span>
    </div>
    <div data-plugin="@deepseek-ai/dsh-client-ui-agent-preset" data-slot="conversation.hero.agentPreset">
      <span style="anchor-name: --dsh-menu-trigger-preset;">
        <button id="preset" aria-haspopup="menu" aria-expanded="false">
          <span id="seat-label">PTC 模式</span>
        </button>
      </span>
    </div>
    <div id="skills-menu" role="menu" style="position-anchor: --dsh-menu-trigger-skills;">
      <button id="skills-standard" role="menuitem"><span>标准模式</span><span>处理代码、文件和资料。</span></button>
    </div>`;
  const trigger = document.getElementById("preset") as InstanceType<Window["HTMLElement"]>;
  const menu = document.createElement("div");
  menu.id = "preset-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("style", "position-anchor: --dsh-menu-trigger-preset;");
  menu.innerHTML = `
    <button id="standard" role="menuitem"><span>标准模式</span><span>处理代码、文件和资料。</span></button>
    <button id="ptc" role="menuitem"><span>PTC 模式</span><span>更适合批量调用工具。</span></button>`;
  trigger.addEventListener("click", () => {
    trigger.setAttribute("aria-expanded", "true");
    document.body.append(menu);
  });
  menu.addEventListener("click", (event) => {
    const item = (event.target as InstanceType<Window["HTMLElement"]>).closest('[role="menuitem"]');
    if (!item) return;
    trigger.setAttribute("aria-expanded", "false");
    menu.remove();
    if (setsSeatLabel) {
      trigger.querySelector("#seat-label")!.textContent = item.querySelector("span")!.textContent;
    }
  });
  return { ...fixture, document, trigger, menu };
}

describe("Agent preset selection", () => {
  it("scopes the preset option to the trigger's own menu when another menu is present", () => {
    const { session, document, trigger, menu, elapsed } = presetPage();
    const wrongClick = vi.fn();
    document.getElementById("skills")!.addEventListener("click", wrongClick);
    document.getElementById("skills-standard")!.addEventListener("click", wrongClick);

    selectPreset(session, "standard");
    expect(trigger.innerText.trim()).toBe("标准模式");
    expect(document.body.contains(menu)).toBe(false);
    expect(wrongClick).not.toHaveBeenCalled();

    // The seat already shows the wanted preset, so a second call only reads the label.
    selectPreset(session, "standard");
    expect(elapsed()).toBe(0);
  });

  it("reports when clicking the preset option did not change the selected preset", () => {
    const { session, trigger, menu } = presetPage(false);
    const clicked = vi.fn();
    menu.querySelector("#standard")!.addEventListener("click", clicked);

    expect(() => selectPreset(session, "standard")).toThrow("preset did not change to standard");
    expect(clicked).toHaveBeenCalledOnce();
    expect(trigger.innerText.trim()).toBe("PTC 模式");
  });

  it("fails instead of searching other menus when the anchored preset menu never opens", () => {
    const fixture = page(() => {});
    fixture.window.document.body.innerHTML = `
      <div data-slot="conversation.hero.agentPreset">
        <span style="anchor-name: --dsh-menu-trigger-preset;">
          <button aria-haspopup="menu" aria-expanded="false">PTC 模式</button>
        </span>
      </div>
      <div role="menu" style="position-anchor: --dsh-menu-trigger-other;">
        <button id="other-standard" role="menuitem">标准模式</button>
      </div>`;
    const other = vi.fn();
    fixture.window.document.getElementById("other-standard")!.addEventListener("click", other);

    expect(() => selectPreset(fixture.session, "standard")).toThrow(
      "could not select preset standard",
    );
    expect(other).not.toHaveBeenCalled();
    expect(fixture.elapsed()).toBe(15_000);
  });
});

it("submits a pending draft through the composer button when Enter leaves it in place", () => {
  const { session, window } = page(() => {});
  window.document.body.innerHTML = `
    <div data-composer-card="true">
      <div data-composer-input="true" contenteditable="true">draft</div>
      <button id="send" aria-label="发送消息"><svg></svg></button>
    </div>
    <button id="sidebar" aria-label="收起右侧边栏"><svg></svg></button>`;
  const send = vi.fn();
  const sidebar = vi.fn();
  window.document.getElementById("send")!.addEventListener("click", send);
  window.document.getElementById("sidebar")!.addEventListener("click", sidebar);

  sendPrompt(session, "draft");

  expect(send).toHaveBeenCalledOnce();
  expect(sidebar).not.toHaveBeenCalled();
});
