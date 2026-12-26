import { globSync } from "node:fs";
import path from "node:path";
import run from "@rollup/plugin-run";
import { defineConfig } from "vite";
import manifest from "./package.json" with { type: "json" };

const MIGRATIONS = "infrastructure/database/migrations";

const migrationEntries = Object.fromEntries(
  globSync(`src/${MIGRATIONS}/Migration*.ts`).map((file) => [
    `${MIGRATIONS}/${path.basename(file, ".ts")}`,
    file,
  ]),
);

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        main: "src/main.ts",
        migrate: "src/migrate.ts",
        "mikro-orm.config": "src/mikro-orm.config.ts",
        ...migrationEntries,
      },
      // WARNING: MikroORM derives entity and table names from class names; without keepNames the bundler renames colliding classes (Tournament$1).
      output: { entryFileNames: "[name].js", keepNames: true },
    },
    sourcemap: true,
    ssr: true,
  },
  plugins: [
    {
      ...run({ execArgv: ["--enable-source-maps"], input: "src/main.ts" }),
      apply: (config) => Boolean(config.build?.watch),
    },
  ],
  ssr: { external: Object.keys(manifest.dependencies), noExternal: true },
});
