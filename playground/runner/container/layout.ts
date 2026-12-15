/** Fixed Linux paths every worker sees inside its container. Host paths never leak in. */
const documents = "/dsh/documents";
export const CONTAINER_LAYOUT = {
  home: "/dsh/home",
  documents,
  // DSH creates its first workspace under the configured Documents directory.
  workspace: `${documents}/deepseek-harness/default-workspace`,
  preview: "/dsh/workspace",
  native: "/dsh/native",
  tmp: "/dsh/tmp",
  runtime: "/dsh/runtime",
} as const;

/** Host-port spacing between environments and between variants. */
export const WORKER_PORT_STRIDE = 100;
export const WORKER_VARIANT_PORT_OFFSET = 1000;
