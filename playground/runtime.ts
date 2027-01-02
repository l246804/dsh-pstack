const isWsl =
  process.platform === "linux" &&
  (process.env.WSL_DISTRO_NAME !== undefined || process.env.WSL_INTEROP !== undefined);

/** Runtime settings used by playground.config.ts; host networking keeps a local gateway reachable. */
export const runtime = {
  containerCommand: (process.env.PLAYGROUND_CONTAINER_COMMAND ?? "docker")
    .split(/\s+/)
    .filter(Boolean),
  stateDir: ".dsh-playground",
  networkMode: process.platform === "linux" && !isWsl ? ("host" as const) : ("bridge" as const),
  publicHost: process.env.PLAYGROUND_PUBLIC_HOST ?? "127.0.0.1",
};
