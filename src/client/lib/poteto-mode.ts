/** Shared client state for the poteto-workflow switch and its header badge. */

import { useCallback, useEffect, useState } from "react";
import type { PotetoModeView } from "../../poteto/projection.ts";

/** Browser event carrying one Session's live switch change. */
const POTETO_MODE_EVENT = "pstack-poteto-mode-change";

const latestSelections = new Map<string, boolean>();

export function publishPotetoMode(sessionId: string, enabled: boolean): void {
  latestSelections.set(sessionId, enabled);
  window.dispatchEvent(new CustomEvent(POTETO_MODE_EVENT, { detail: { sessionId, enabled } }));
}

/** Slot props shared by the switch and the badge. */
export interface PotetoModeInjected {
  readonly sessionId: string;
  readonly readMode: () => Promise<boolean>;
}

export function usePotetoMode(
  sessionId: string,
  readMode: () => Promise<boolean>,
  projected: PotetoModeView | undefined,
): { mode: boolean | undefined; supported: boolean; setMode: (enabled: boolean) => void } {
  const [selected, setSelected] = useState<boolean | undefined>();
  const supported = projected?.supported !== false;

  useEffect(() => {
    if (!supported) return;
    let live = true;
    let changed = false;
    void readMode().then(
      (value) => {
        if (!live || changed) return;
        latestSelections.set(sessionId, value);
        setSelected(value);
      },
      () => undefined,
    );
    const onChange = (event: Event): void => {
      const detail = (event as CustomEvent<{ sessionId: string; enabled: boolean }>).detail;
      if (detail.sessionId === sessionId) {
        changed = true;
        setSelected(detail.enabled);
      }
    };
    window.addEventListener(POTETO_MODE_EVENT, onChange);
    return () => {
      live = false;
      window.removeEventListener(POTETO_MODE_EVENT, onChange);
    };
  }, [readMode, sessionId, supported]);

  const setMode = useCallback(
    (enabled: boolean): void => {
      setSelected(enabled);
      publishPotetoMode(sessionId, enabled);
    },
    [sessionId],
  );

  const mode = selected ?? latestSelections.get(sessionId) ?? projected?.enabled;
  return { mode: supported ? mode : false, supported, setMode };
}
