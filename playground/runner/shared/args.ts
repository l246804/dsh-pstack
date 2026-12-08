import { isVariant, type Variant } from "../types.ts";

export const workerScope = {
  variant: { type: "string" },
  environment: { type: "string" },
} as const;

export function requiredArg(flag: string, value: string | undefined): string {
  if (!value?.trim()) throw new Error(`${flag} is required`);
  return value;
}

export function variantArg(value: string | undefined): Variant {
  if (!isVariant(value)) throw new Error("--variant must be native or adapted");
  return value;
}

export function workerArg(raw = "0"): number {
  const worker = Number(raw);
  if (!raw.trim() || !Number.isSafeInteger(worker) || worker < 0) {
    throw new Error("--worker must be a non-negative integer");
  }
  return worker;
}

export function parseList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}
