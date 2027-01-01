#!/usr/bin/env node
// Download the @changfenhuang/dsh-genui tarball used by render target seed into vendor/.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseOptions } from "../../scripts/lib/cli.ts";

export const GENUI_PACKAGE_NAME = "@changfenhuang/dsh-genui";
export const DEFAULT_GENUI_VERSION = "0.23.1";
export const GENUI_INTEGRITIES: Record<string, string> = {
  "0.23.1":
    "sha512-4JLbVyCF9Hy4Ea1NqbgsO3RfpfGz88ELZfnFT2NGOf+RaeiABYxJFDN8RP5nTWLQ4PEPGkZ2CoCtnm1UV/smMQ==",
};

export function genuiTarballFileName(version: string): string {
  return `changfenhuang-dsh-genui-${version}.tgz`;
}

export function verifySri(data: Uint8Array, integrity: string): boolean {
  const [algo, expected] = integrity.split("-");
  if (algo !== "sha512" || !expected) return false;
  const actual = createHash("sha512").update(data).digest("base64");
  return actual === expected;
}

export async function fetchGenuiTarball(
  options: { version?: string; vendorDir?: string } = {},
): Promise<string> {
  const version = options.version ?? process.env.PLAYGROUND_GENUI_VERSION ?? DEFAULT_GENUI_VERSION;
  const here = dirname(fileURLToPath(import.meta.url));
  const vendorDir = options.vendorDir ?? resolve(here, "..", "vendor");
  const destination = join(vendorDir, genuiTarballFileName(version));
  const pinnedIntegrity = GENUI_INTEGRITIES[version];
  if (
    pinnedIntegrity &&
    existsSync(destination) &&
    verifySri(readFileSync(destination), pinnedIntegrity)
  ) {
    console.log(`fetch-genui: cached ${destination} (sha512 verified)`);
    return destination;
  }

  const registryBase = (
    process.env.NPM_CONFIG_REGISTRY ??
    process.env.npm_config_registry ??
    "https://registry.npmjs.org"
  ).replace(/\/$/, "");
  const metaUrl = `${registryBase}/${encodeURIComponent(GENUI_PACKAGE_NAME).replace("%40", "@")}/${version}`;
  const metaResponse = await fetch(metaUrl);
  if (!metaResponse.ok)
    throw new Error(`fetch-genui: metadata request failed ${metaResponse.status}: ${metaUrl}`);
  const meta = (await metaResponse.json()) as { dist?: { tarball?: string; integrity?: string } };
  const tarballUrl = meta.dist?.tarball;
  const integrity = meta.dist?.integrity ?? pinnedIntegrity;
  if (!tarballUrl || !integrity)
    throw new Error(
      `fetch-genui: missing tarball or integrity for ${GENUI_PACKAGE_NAME}@${version}`,
    );

  const response = await fetch(tarballUrl);
  if (!response.ok)
    throw new Error(`fetch-genui: tarball request failed ${response.status}: ${tarballUrl}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!verifySri(bytes, integrity))
    throw new Error(`fetch-genui: sha512 mismatch for ${tarballUrl}`);

  mkdirSync(vendorDir, { recursive: true });
  const temporary = `${destination}.tmp-${process.pid}`;
  writeFileSync(temporary, bytes);
  renameSync(temporary, destination);
  console.log(
    `fetch-genui: downloaded ${destination} (${bytes.byteLength} bytes, sha512 verified)`,
  );
  return destination;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = parseOptions({ version: { type: "string" } });
  fetchGenuiTarball(options.version === undefined ? {} : { version: options.version }).catch(
    (error: unknown) => {
      console.error(`fetch-genui: ${error instanceof Error ? error.message : String(error)}`);
      process.exit(1);
    },
  );
}
