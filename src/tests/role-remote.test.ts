import { describe, expect, it } from "vite-plus/test";
import type { TypertClientRemote } from "@deepseek-ai/dsh-typert-protocol";

import { pstackRolesRemote } from "../roles/role-remote.ts";
import { pstackPotetoRemote } from "../poteto/remote.ts";
import { POTETO_CHECKPOINT_PROMPT_MAXIMUM } from "../poteto/checkpoint-prompt.ts";

import { pstackHostContribution } from "../shared/remote.ts";

describe("pstack role Remote contribution", () => {
  it("registers strict Host invocations for every Gateway endpoint", () => {
    expect(pstackHostContribution.face).toBe("host");
    expect(pstackHostContribution.package).toBe(pstackRolesRemote.package);
    expect(
      pstackHostContribution.invocations.map(
        (descriptor) => descriptor.namespace + "/" + descriptor.method,
      ),
    ).toEqual([
      "pstackRoles/status",
      "pstackRoles/catalogue",
      "pstackRoles/save",
      "pstackRoles/saveMany",
      "pstackRoles/budget",
      "pstackPotetoMode/status",
      "pstackPotetoMode/setEnabled",
      "pstackPotetoMode/getDefault",
      "pstackPotetoMode/setDefault",
      "pstackPotetoMode/getAgentTeamDefault",
      "pstackPotetoMode/setAgentTeamDefault",
      "pstackPotetoMode/getSubagentModelRestrictionDefault",
      "pstackPotetoMode/setSubagentModelRestrictionDefault",
      "pstackPotetoMode/getCheckpointSettings",
      "pstackPotetoMode/setCheckpointSettings",
      "pstackPotetoMode/getCheckpointPrompt",
      "pstackPotetoMode/setCheckpointPrompt",
      "pstackPotetoMaintenance/scanLegacySessions",
      "pstackPotetoMaintenance/queueLegacyRepair",
      "pstackPotetoMaintenance/consumeLegacyRepairResult",
      "pstackReleaseNotes/getReleaseStatus",
      "pstackReleaseNotes/readReleaseNotes",
      "pstackReleaseNotes/acknowledgeRelease",
    ]);
    for (const descriptor of pstackHostContribution.invocations) {
      expect([
        "pstackRoles",
        "pstackPotetoMode",
        "pstackPotetoMaintenance",
        "pstackReleaseNotes",
      ]).toContain(descriptor.service);
      expect(descriptor.invocation.kind).toBe("direct");
    }
  });

  it("declares every role operation with strict result decoders", () => {
    expect(pstackRolesRemote.descriptors.map((descriptor) => descriptor.method)).toEqual([
      "status",
      "catalogue",
      "save",
      "saveMany",
      "budget",
    ]);
    for (const descriptor of pstackRolesRemote.descriptors) {
      expect(descriptor.result.mode).toBe("strict");
      if (descriptor.result.mode === "strict") expect(descriptor.result.decode).toBeDefined();
    }
  });

  it("validates checkpoint settings through the strict poteto codec", () => {
    const method = pstackPotetoRemote.methods["pstackPotetoMode/setCheckpointSettings"];
    if (method === undefined) throw new Error("checkpoint method missing");
    expect(
      method
        .input()
        .create()
        .parse({
          settings: { contextPercent: 60, triggerTurns: 12, repeatTurns: 8 },
        }),
    ).toEqual({
      settings: { contextPercent: 60, triggerTurns: 12, repeatTurns: 8 },
    });
    expect(() =>
      method
        .input()
        .create()
        .parse({
          settings: { contextPercent: 101, triggerTurns: 10, repeatTurns: 10 },
        }),
    ).toThrow("contextPercent");
  });

  it("rejects blank or oversized checkpoint prompt writes before invocation", () => {
    const setPrompt = pstackPotetoRemote.methods["pstackPotetoMode/setCheckpointPrompt"];
    if (setPrompt === undefined) throw new Error("checkpoint prompt method missing");
    const parse = (prompt: unknown) => setPrompt.input().create().parse({ prompt });
    expect(parse("  Keep the workflow.  ")).toEqual({ prompt: "Keep the workflow." });
    expect(() => parse("   ")).toThrow("prompt");
    expect(() => parse("x".repeat(POTETO_CHECKPOINT_PROMPT_MAXIMUM + 1))).toThrow("prompt");
    expect(() => parse(42)).toThrow("prompt");

    const getPrompt = pstackPotetoRemote.methods["pstackPotetoMode/getCheckpointPrompt"];
    if (getPrompt === undefined || getPrompt.result.mode !== "strict") {
      throw new Error("checkpoint prompt read codec missing");
    }
    expect(getPrompt.result.create().parse({ prompt: "Keep the workflow." })).toEqual({
      prompt: "Keep the workflow.",
    });
    expect(() => getPrompt.result.create().parse({ prompt: " " })).toThrow("prompt");
  });

  it("rejects a malformed save request before invocation", () => {
    const save = pstackRolesRemote.methods["pstackRoles/save"]!;
    const codec = save.parameters[0]!.codec;
    if (codec.mode !== "strict") throw new Error("expected a strict codec");
    expect(() => codec.create().parse({ key: 42, routes: [] })).toThrow("request.key");
    expect(() =>
      save
        .input()
        .create()
        .parse({ request: { key: 42, routes: [] } }),
    ).toThrow("request.key");
  });

  it("validates batch rows and forwards them with cancellation", async () => {
    const method = pstackRolesRemote.methods["pstackRoles/saveMany"]!;
    const requests = [{ key: "bug-fix", routes: [] }];
    expect(method.input().create().parse({ requests })).toEqual({ requests });
    expect(() => method.input().create().parse({ requests: {} })).toThrow("requests");
    expect(() =>
      method
        .input()
        .create()
        .parse({ requests: [{ key: "bug-fix", routes: [{}] }] }),
    ).toThrow("request.routes");
    const signal = new AbortController().signal;
    const calls: unknown[][] = [];
    const results = [{ ok: false, reason: "unknown model" }];
    const remote = {
      pstackRoles: {
        saveMany: async (...args: unknown[]) => {
          calls.push(args);
          return { ok: true, value: results };
        },
      },
    } as unknown as TypertClientRemote;
    await expect(method.invoke(remote, { requests }, signal)).resolves.toEqual({
      ok: true,
      value: results,
    });
    expect(calls).toEqual([[requests, signal]]);
    if (method.result.mode !== "strict") throw new Error("expected a strict codec");
    expect(method.result.create().parse(results)).toEqual(results);
    expect(
      () => method.result.mode === "strict" && method.result.create().parse([{ ok: true }]),
    ).toThrow("snapshot");
  });

  it("decodes named input and forwards the request and signal", async () => {
    const save = pstackRolesRemote.methods["pstackRoles/save"]!;
    const request = { key: "bug-fix", routes: [] };
    expect(save.input().create().parse({ request })).toEqual({ request });

    const signal = new AbortController().signal;
    const calls: unknown[][] = [];
    const remote = {
      pstackRoles: {
        save: async (...args: unknown[]) => {
          calls.push(args);
          return { ok: true as const, value: { ok: false as const, reason: "not used" } };
        },
      },
    } as unknown as TypertClientRemote;
    await save.invoke(remote, { request }, signal);
    expect(calls).toEqual([[request, signal]]);
  });
});
