import { parseArgs, type ParseArgsOptionsConfig } from "node:util";

export function parseOptions<Options extends ParseArgsOptionsConfig>(
  options: Options,
  args = process.argv.slice(2),
) {
  // Vite+ forwards a bare -- between task arguments and user arguments.
  return parseArgs({ options, args: args.filter((arg) => arg !== "--") }).values;
}

export function parseOptionsWithPositionals<Options extends ParseArgsOptionsConfig>(
  options: Options,
  args = process.argv.slice(2),
) {
  return parseArgs({
    options,
    args: args.filter((arg) => arg !== "--"),
    allowPositionals: true,
  });
}
