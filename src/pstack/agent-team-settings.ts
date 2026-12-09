import type { Context } from "@deepseek-ai/cordis";
import type {} from "@deepseek-ai/dsh-agent-team";
import type { ConfigEditor } from "@deepseek-ai/dsh-config-editor";

const AGENT_TEAM_ENTRY = "@deepseek-ai/dsh-agent-team";

export class AgentTeamSettings {
  constructor(private readonly ctx: Context) {}

  /** Read the Agent Teams default used by new sessions. */
  getDefault(): { enabled: boolean } {
    const config = this.agentTeamConfig();
    return { enabled: config?.current["defaultEnabled"] === true };
  }

  /** Save the Agent Teams default used by new sessions. */
  async setDefault(enabled: boolean, signal?: AbortSignal): Promise<{ enabled: boolean }> {
    signal?.throwIfAborted();
    const config = this.agentTeamConfig();
    if (config === undefined) throw new Error("Agent Teams configuration is not available");
    await config.editor.edit(config.entry, (current) => ({ ...current, defaultEnabled: enabled }));
    return { enabled };
  }

  private agentTeamConfig():
    | {
        readonly editor: ConfigEditor;
        readonly entry: ReturnType<ConfigEditor["entries"]>[number];
        readonly current: Record<string, unknown>;
      }
    | undefined {
    const editor = this.ctx.get("configEditor") as ConfigEditor | undefined;
    if (editor === undefined) return undefined;
    const config = editor
      .configuration()
      .find(({ entry }) => entry.options.name === AGENT_TEAM_ENTRY);
    if (config === undefined) return undefined;
    return {
      editor,
      entry: config.entry,
      current: { ...config.inherited, ...config.override },
    };
  }
}
