#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const __dirname = import.meta.dirname;
const FRONT_ROOT = path.resolve(__dirname, "..");

const IMPORTS_TYPES = [".nuxt/types/imports.d.ts", ".nuxt/types/nitro-imports.d.ts"].map((file) =>
  path.join(FRONT_ROOT, file),
);

const OUTPUT = path.join(FRONT_ROOT, ".oxlintrc.generated.json");

const NODE_AND_NUXT_GLOBALS = ["defineNuxtConfig", "process"];

const VUE_MACROS = [
  "defineEmits",
  "defineExpose",
  "defineModel",
  "defineOptions",
  "defineProps",
  "defineSlots",
  "withDefaults",
];

const readAutoImportNames = () =>
  IMPORTS_TYPES.flatMap((file) => {
    let source: string;

    try {
      source = readFileSync(file, "utf-8");
    } catch {
      console.error(`Missing ${file}. Run "pnpm exec nuxt prepare" in apps/front first.`);
      process.exit(1);
    }

    const names = [...source.matchAll(/^\s*const (?<name>\$?\w+):/gmu)].map((match) => match[1]);

    if (names.length === 0) {
      console.error(`No auto-import names found in ${file}. Nuxt changed its format?`);
      process.exit(1);
    }

    return names;
  });

const globals = Object.fromEntries(
  [...new Set([...readAutoImportNames(), ...VUE_MACROS, ...NODE_AND_NUXT_GLOBALS])]
    .toSorted()
    .map((name) => [name, "readonly"]),
);

// WARNING: Nitro resolves workspace packages through node_modules and skips their auto-imports, so app composables crash in server routes.
const SERVER_RESTRICTED_IMPORTS = {
  paths: [
    {
      message: "Nitro routes have no Nuxt app context. Use serverApiFetch from server/utils/api.",
      name: "@sarpbc/composables/api-fetch",
    },
  ],
  patterns: [
    {
      message: "App composables need the Nuxt app context, which Nitro routes do not have.",
      regex: "^~{1,2}/(?:app/)?composables/",
    },
  ],
};

const config = {
  env: { browser: true },
  extends: ["../../.oxlintrc.json"],
  globals,
  overrides: [
    {
      files: ["server/**"],
      rules: { "no-restricted-imports": ["error", SERVER_RESTRICTED_IMPORTS] },
    },
  ],
  rules: {
    "no-undef": "error",
  },
};

writeFileSync(OUTPUT, `${JSON.stringify(config, null, 2)}\n`);
