/** Browser-safe composition of the plugin's Remote namespaces. */
import type { TypertContribution } from "@deepseek-ai/dsh-typert-registry";
import type { TypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol";
import { REMOTE_PACKAGE, remoteInfo } from "../lib/typert-method.ts";
import { pstackRolesRemote } from "../roles/role-remote.ts";
import { pstackPotetoRemote } from "../poteto/remote.ts";
import { pstackPotetoMaintenanceRemote } from "../poteto/maintenance-remote.ts";
import { pstackReleaseNotesRemote } from "../release-notes/remote.ts";

const remotes = [
  pstackRolesRemote,
  pstackPotetoRemote,
  pstackPotetoMaintenanceRemote,
  pstackReleaseNotesRemote,
];
export const pstackClientRemote: TypertRemoteInfo = remoteInfo(
  remotes.flatMap((remote) => remote.descriptors),
);

/** Typert permits one Host face per package, registered by the plugin root. */
export const pstackHostContribution: TypertContribution = {
  package: REMOTE_PACKAGE,
  face: "host",
  schemas: [],
  model: { services: [], events: [], objects: [] },
  invocations: pstackClientRemote.descriptors,
};
