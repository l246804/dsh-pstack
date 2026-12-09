import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-agent";
import type { SessionId } from "@deepseek-ai/dsh-session";
import type { Domain } from "@deepseek-ai/dsh-storage-domain";
import type { potetoDomainSpec } from "../poteto/storage.ts";
import { readSettings } from "./settings.ts";

/** A session snapshots the global model restriction independently of Poteto mode. */
export class SubagentModelRestriction {
  constructor(
    private readonly ctx: Context,
    private readonly domainReady: Promise<Domain<typeof potetoDomainSpec>>,
  ) {
    this.ctx.effect(
      () =>
        this.ctx.on(
          "agent/created",
          async ({ agent, source }) => {
            if (source === "resume" || source === "compact") return undefined;
            const enabled = readSettings().restrictSubagentModels;
            const table = (await this.domainReady).table("restrict_subagent_models");
            if (table.get(agent.session.id) === undefined)
              await table.put(agent.session.id, enabled);
            return undefined;
          },
          { global: true },
        ),
      "pstack.poteto-toggle.subagent-model-default",
    );
  }

  async forSession(sessionId: SessionId): Promise<boolean> {
    const domain = await this.domainReady;
    return domain.table("restrict_subagent_models").get(sessionId) ?? false;
  }
}
