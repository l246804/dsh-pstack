/** Visually hidden marker that highlights the model selector effort caption while on. */

import type { ReactElement } from "react";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";

import type {} from "../session-projection-types.ts";
import { usePotetoMode, type PotetoModeInjected } from "../lib/poteto-mode.ts";

type IndicatorProps = PotetoModeInjected &
  Pick<PropsRuntime<"conversation.input.right">, "useProjection"> & {
    readonly t: (key: "enabledLabel") => string;
  };

export function PotetoModeIndicator(props: IndicatorProps): ReactElement | null {
  const { sessionId, readMode, t, useProjection } = props;
  const projected = useProjection("potetoMode");
  const { mode } = usePotetoMode(sessionId, readMode, projected);

  if (!mode) return null;
  return (
    <span className="pstack-poteto-indicator" role="status">
      {t("enabledLabel")}
    </span>
  );
}
