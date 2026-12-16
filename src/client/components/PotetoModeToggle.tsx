/** Session poteto-workflow switch in the model options menu. */

import { useId, useState } from "react";
import type { ReactElement } from "react";
import { Switch } from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type {} from "@deepseek-ai/dsh-client-ui-model-selection/client";
import type {} from "../session-projection-types.ts";
import { describeError } from "../../lib/errors.ts";
import { usePotetoMode, type PotetoModeInjected } from "../lib/poteto-mode.ts";
import { showToast } from "../lib/toast.ts";

export interface PotetoModeToggleInjected extends PotetoModeInjected {
  readonly selectMode: (enabled: boolean) => Promise<string | null>;
  readonly t: (
    key: "label" | "description" | "failed" | "enabledLabel" | "enabledNotice" | "disabledNotice",
    vars?: Record<string, string | number>,
  ) => string;
}

export function PotetoModeToggle(
  props: PotetoModeToggleInjected &
    Pick<PropsRuntime<"conversation.input.model.options">, "useProjection" | "locked">,
): ReactElement | null {
  const { sessionId, readMode, selectMode, t, useProjection, locked } = props;
  const projected = useProjection("potetoMode");
  const { mode, supported, setMode } = usePotetoMode(sessionId, readMode, projected);
  const [pending, setPending] = useState(false);
  const descriptionId = useId();

  if (mode === undefined || !supported) return null;

  const select = (next: boolean): void => {
    setPending(true);
    void selectMode(next)
      .then(
        (failure) => {
          if (failure === null) {
            setMode(next);
            showToast({
              tone: next ? "success" : "neutral",
              text: t(next ? "enabledNotice" : "disabledNotice"),
            });
          } else {
            showToast({ tone: "error", text: t("failed", { message: failure }) });
          }
        },
        (reason: unknown) => {
          showToast({ tone: "error", text: t("failed", { message: describeError(reason) }) });
        },
      )
      .finally(() => setPending(false));
  };

  return (
    <div className="pstack-poteto-row">
      <span className="pstack-poteto-label">{t("label")}</span>
      <span id={descriptionId} className="pstack-visually-hidden">
        {t("description")}
      </span>
      <Switch
        className="pstack-poteto-switch"
        checked={mode}
        disabled={pending || locked}
        label={t("label")}
        title={t("description")}
        describedBy={descriptionId}
        onChange={select}
      />
    </div>
  );
}
