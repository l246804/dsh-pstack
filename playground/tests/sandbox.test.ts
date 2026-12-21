import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";

import type { ProviderPlan } from "../runner/config/provider.ts";
import { imageTag } from "../runner/container/image.ts";
import { containerSpec, dockerRunArgs } from "../runner/container/spec.ts";
import { writePstackSettings, writeRoleFile } from "../runner/worker/home.ts";
import type { PlaygroundConfig } from "../runner/types.ts";
import type { WorkerPaths } from "../runner/worker/worker.ts";

const temporary = mkdtempSync(join(tmpdir(), "dsh-sandbox-"));

afterAll(() => rmSync(temporary, { recursive: true, force: true }));

function workerPaths(): WorkerPaths {
  const root = join(temporary, "worker");
  const isolatedRoot = join(temporary, "isolated");
  return {
    id: "w0",
    environmentId: "base",
    variant: "adapted",
    root,
    isolatedRoot,
    home: join(root, "home"),
    workspaceRoot: join(isolatedRoot, "workspace"),
    nativeMount: join(isolatedRoot, "native"),
    urlFile: join(root, "web-url.txt"),
    logFile: join(root, "web.log"),
    containerName: "dsh-playground-adapted-base-w0",
    containerHome: "/dsh/home",
    containerWorkspace: "/dsh/documents/deepseek-harness/default-workspace",
    containerNative: "/dsh/native",
    containerTmp: "/dsh/tmp",
    containerRuntime: "/dsh/runtime",
  };
}

const plan: ProviderPlan = {
  providers: {
    "provider-a": {
      kind: "pi-ai",
      apiKeyEnv: "TEST_PROVIDER_KEY",
      apiKey: "secret-value",
      reasoning: "low",
      models: [{ id: "model-a" }],
    },
  },
  main: { provider: "provider-a", model: "model-a", effort: "low" },
};

describe("worker pstack seeding", () => {
  it("seeds both native and adapted pstack files under the pstack directory", () => {
    const base = workerPaths();
    const native = {
      ...base,
      variant: "native" as const,
      home: join(temporary, "native-home"),
    };
    const adapted = {
      ...base,
      variant: "adapted" as const,
      home: join(temporary, "adapted-home"),
    };
    const config: Pick<PlaygroundConfig, "roleModels"> = {
      roleModels: { "bug-fix": { provider: "p", model: "m", effort: "low" } },
    };

    writeRoleFile(native, config);
    writePstackSettings(native, false);
    writeRoleFile(adapted, config);
    writePstackSettings(adapted, true);

    for (const worker of [native, adapted]) {
      expect(existsSync(join(worker.home, "pstack", "models.json"))).toBe(true);
      expect(existsSync(join(worker.home, "pstack", "settings.json"))).toBe(true);
      expect(existsSync(join(worker.home, "pstack-models.json"))).toBe(false);
      expect(existsSync(join(worker.home, "pstack-settings.json"))).toBe(false);
    }
    expect(readFileSync(join(native.home, "pstack", "models.json"), "utf8")).toContain('"p"');
  });
});

describe("docker container spec", () => {
  it("mounts only the worker roots and never the repository", () => {
    const paths = workerPaths();
    mkdirSync(paths.home, { recursive: true });
    mkdirSync(paths.nativeMount, { recursive: true });
    const spec = containerSpec({
      paths,
      plan,
      image: "dsh-playground:test",
      networkMode: "bridge",
      hostPort: 49152,
    });
    expect(
      spec.mounts,
      "worker containers mount only worker roots; never the repository, scenario definitions or host home",
    ).toEqual([
      { source: paths.workspaceRoot, target: paths.containerWorkspace, readonly: false },
      { source: paths.home, target: paths.containerHome, readonly: false },
      { source: join(paths.isolatedRoot, "tmp"), target: paths.containerTmp, readonly: false },
      {
        source: join(paths.isolatedRoot, "xdg-runtime"),
        target: paths.containerRuntime,
        readonly: false,
      },
      { source: paths.nativeMount, target: paths.containerNative, readonly: true },
    ]);
    expect(JSON.stringify(spec)).not.toContain("dsh-pstack");
  });

  it("passes the provider key and strips host credentials", () => {
    const paths = workerPaths();
    mkdirSync(paths.home, { recursive: true });
    const spec = containerSpec({
      paths,
      plan,
      image: "dsh-playground:test",
      networkMode: "bridge",
      hostPort: 49152,
    });
    expect(spec.env.TEST_PROVIDER_KEY).toBe("secret-value");
    expect(spec.env.DSH_HOME).toBe(paths.containerHome);
    expect(spec.env.HOME).toBe(paths.containerHome);
    expect(spec.env).not.toHaveProperty("GITHUB_TOKEN");
    expect(spec.env).not.toHaveProperty("GH_TOKEN");
  });

  it("builds a hardened docker run command with a loopback publish", () => {
    const paths = workerPaths();
    mkdirSync(paths.home, { recursive: true });
    const args = dockerRunArgs(
      containerSpec({
        paths,
        plan,
        image: "dsh-playground:test",
        networkMode: "bridge",
        hostPort: 49152,
      }),
    );
    expect(args).toContain("--read-only");
    expect(args).toContain("host.docker.internal:host-gateway");
    expect(args).toContain("--cap-drop");
    expect(args).toContain("no-new-privileges");
    expect(args).toContain("127.0.0.1:49152:8080");
    expect(args.at(-1)).toBe("dsh-playground:test");
    const hostArgs = dockerRunArgs(
      containerSpec({
        paths,
        plan,
        image: "dsh-playground:test",
        networkMode: "host",
        hostPort: 49152,
      }),
    );
    expect(hostArgs).toContain("--network");
    expect(hostArgs).toContain("host");
    expect(hostArgs).not.toContain("--publish");
  });

  it("uses the dsh version and host architecture in the image tag", () => {
    expect(imageTag("0.2.2-rc.4", "arm64")).toBe("dsh-playground:0.2.2-rc.4-arm64");
  });
});
