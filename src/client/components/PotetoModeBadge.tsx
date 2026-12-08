/** Status badge shown in the session header while poteto workflow is on. */

import type { ReactElement } from "react";
import { IconSparkleRegular, Tag } from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";

import type {} from "../session-projection-types.ts";
import { usePotetoMode, type PotetoModeInjected } from "../lib/poteto-mode.ts";

type BadgeProps = PotetoModeInjected &
  Pick<PropsRuntime<"conversation.session.header.actions">, "useProjection"> & {
    readonly t: (key: "enabledLabel" | "label") => string;
  };

export function PotetoModeBadge(props: BadgeProps): ReactElement | null {
  const { sessionId, readMode, t, useProjection } = props;
  const projected = useProjection("potetoMode");
  const { mode } = usePotetoMode(sessionId, readMode);
  const effectiveMode = mode ?? projected?.enabled;

  if (!effectiveMode) return null;
  return (
    <span title={t("enabledLabel")} className="pstack-poteto-badge-wrap">
      <Tag tone="quiet" className="pstack-poteto-badge">
        <IconSparkleRegular size={11} aria-hidden="true" />
        {t("label")}
      </Tag>
    </span>
  );
}
