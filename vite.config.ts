import { posix } from "node:path";

import { defineConfig } from "vite-plus";

import { listPstackOverrides, PSTACK_OVERRIDES } from "./scripts/lib/pstack-overrides.ts";

const overridePaths = listPstackOverrides();

/** DSH provides its own runtime packages; never bundle them. */
const dshProvided = /^@deepseek-ai\//;

/** The renderer reads module metadata after the factory has returned. */
const clientBanner = `(() => {
	let registeredStylesheets;
	window.__ModuleLoader__.load({
		id: "dsh-pstack",
		meta: () => ({ stylesheets: registeredStylesheets }),
		factory: (require) => {`;
const clientFooter = `			registeredStylesheets = module.exports.stylesheets;
			return module.exports;
		},
	});
})();`;

export default defineConfig({
  pack: [
    {
      entry: "./src/*.ts",
      dts: {
        generator: "tsgo",
      },
      deps: {
        neverBundle: [dshProvided],
        dts: {
          neverBundle: [dshProvided],
        },
      },
      exports: {
        customExports: {
          "./locale/*.json": "./locale/*.json",
          "./client": "./dist/client.js",
        },
      },
      copy: [
        // Copy entries run concurrently. Each output file has one source.
        {
          from: [
            "native/pstack/**/*",
            "!native/pstack/docs/harness/dsh.md",
            ...overridePaths.map((path) => `!native/pstack/${path}`),
          ],
          to: "dist",
          flatten: false,
        },
        { from: "src/dsh.md", to: "dist/pstack/docs/harness" },
        ...overridePaths.map((path) => ({
          from: `${PSTACK_OVERRIDES}/${path}`,
          to: `dist/pstack/${posix.dirname(path)}`,
        })),
        { from: "skills/.agents/skills", to: "dist/skills", rename: "vendored" },
        { from: "skills/authored", to: "dist/skills", rename: "authored" },
      ],
    },
    {
      name: "dsh-pstack/client",
      cwd: ".",
      entry: ["./src/client/index.ts"],
      outDir: "dist",
      format: "cjs",
      inputOptions: { platform: "browser" },
      dts: false,
      clean: false,
      sourcemap: false,
      exports: false,
      deps: {
        neverBundle: ["react", "react/jsx-runtime", "react-dom", "react-dom/client", dshProvided],
      },
      outputOptions: {
        entryFileNames: "client.js",
        banner: clientBanner,
        footer: clientFooter,
        intro: "var module = { exports: {} }; var exports = module.exports;",
      },
    },
  ],
  test: {
    include: [
      "tests/**/*.test.{ts,tsx,mjs}",
      "src/tests/**/*.test.{ts,tsx,mjs}",
      "native/tests/**/*.test.{ts,tsx,mjs}",
      "playground/tests/**/*.test.{ts,tsx,mjs}",
    ],
  },
  run: {
    tasks: {
      // Repository level: build, static checks, release consistency.
      build: {
        command: "vp pack",
      },
      typecheck: {
        command: "tsc --noEmit -p tsconfig.json",
      },
      "metadata:check": {
        command: "vpx scripts/release-metadata.ts --check",
        cache: false,
      },

      // native: pinned upstream and the generated baseline tree.
      "native:fetch": {
        command: "vpx native/scripts/fetch-upstream.ts",
        cache: false,
      },
      "native:fetch:latest": {
        command: "vpx native/scripts/fetch-upstream.ts --latest",
        cache: false,
      },
      "native:generate": {
        command: "vpx native/scripts/fetch-upstream.ts && vpx native/scripts/generate-pstack.ts",
        cache: false,
      },
      "native:generate:check": {
        command:
          "vpx native/scripts/fetch-upstream.ts && vpx native/scripts/generate-pstack.ts --check",
        cache: false,
      },

      // playground: dsh-web-profile-playground based validation.
      "playground:typecheck": {
        command: "tsc --noEmit -p playground/tsconfig.json",
      },
      "playground:fetch-genui": {
        command: "vpx playground/scripts/fetch-genui.ts",
        cache: false,
      },
      "playground:pack": {
        command: "vpx playground/scripts/pack-plugin.ts",
        dependsOn: ["build"],
        cache: false,
      },
      "playground:doctor": {
        command: "pnpm exec dsh-wpp doctor --config playground/playground.config.ts",
        dependsOn: ["playground:fetch-genui", "playground:pack"],
        cache: false,
      },
      "playground:image": {
        command: "pnpm exec dsh-wpp image build --config playground/playground.config.ts",
        cache: false,
      },
      "playground:list": {
        command: "pnpm exec dsh-wpp list --config playground/playground.config.ts",
        cache: false,
      },
      "playground:prepare": {
        command: "vpx playground/scripts/prepare.ts",
        cache: false,
      },
      "playground:stop": {
        command: "vpx playground/scripts/stop.ts",
        cache: false,
      },
      "playground:clean": {
        command: "pnpm exec dsh-wpp clean --config playground/playground.config.ts",
        cache: false,
      },
      "playground:open": {
        command: "vpx playground/scripts/manual.ts --mode open --environment preview",
        dependsOn: ["playground:pack", "playground:fetch-genui"],
        cache: false,
      },
      "playground:reset": {
        command: "vpx playground/scripts/manual.ts --mode reset --environment preview",
        dependsOn: ["playground:pack", "playground:fetch-genui"],
        cache: false,
      },
      "playground:close": {
        command: "vpx playground/scripts/manual.ts --mode close --environment preview",
        cache: false,
      },
      "playground:ui:open": {
        command: "vpx playground/scripts/manual.ts --mode open --environment ui",
        dependsOn: ["playground:pack", "playground:fetch-genui"],
        cache: false,
      },
      "playground:ui:reset": {
        command: "vpx playground/scripts/manual.ts --mode reset --environment ui",
        dependsOn: ["playground:pack", "playground:fetch-genui"],
        cache: false,
      },
      "playground:ui:close": {
        command: "vpx playground/scripts/manual.ts --mode close --environment ui",
        cache: false,
      },
      "playground:gap-lock": {
        command: "vpx playground/scripts/gap-lock.ts",
        cache: false,
      },
    },
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    ignorePatterns: ["native/upstream", "native/pstack", "**/*.md"],
  },
  fmt: {
    ignorePatterns: ["native/upstream", "native/pstack", "**/*.md"],
  },
  staged: {
    "*": "vp check --fix",
  },
});
