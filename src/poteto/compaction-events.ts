/** Minimal local shape for DSH compaction events used by checkpoint reset. */

declare module "@deepseek-ai/dsh-session/types" {
  interface SessionEventMap {
    "compaction/end": {
      readonly compactionId: string;
      readonly sourceCommandId?: string;
      readonly turn: number | null;
      readonly error?: string;
    };
  }
}

export {};
