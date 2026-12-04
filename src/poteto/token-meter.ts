/** Minimal reader for the optional official `tokenMeter` service. */

import type { Session } from "@deepseek-ai/dsh-session";

/**
 * The subset of `ctx.tokenMeter` this plugin reads. DSH 0.2.3-alpha.3 exposes
 * `contextPressure(session)` with these optional fields.
 */
export interface TokenMeterReader {
  contextPressure(session: Session): {
    readonly pressureTokens?: number;
    readonly contextWindow?: number;
  };
}
