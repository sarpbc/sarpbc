import { createRequire } from "node:module";
import path from "node:path";

import {
  addComponentsDir,
  addImports,
  addPluginTemplate,
  createResolver,
  defineNuxtModule,
  hasNuxtModule,
} from "@nuxt/kit";

import { LOCALES } from "./config";

const REQUIRED_MODULES = ["@nuxtjs/i18n", "@sarpbc/composables"];

export default defineNuxtModule({
  meta: {
    name: "@sarpbc/ui",
  },
  setup(_options, nuxt) {
    for (const name of REQUIRED_MODULES) {
      if (!hasNuxtModule(name, nuxt)) {
        throw new Error(`@sarpbc/ui requires the ${name} module.`);
      }
    }

    const resolver = createResolver(import.meta.url);

    const { resolve } = createRequire(import.meta.url);
    const design = path.posix.dirname(resolve("@sarpbc/design").replaceAll("\\", "/"));
    nuxt.options.css.unshift(resolve("@sarpbc/design/tokens.css"));
    nuxt.options.css.push(resolver.resolve("./runtime/prose.css"));
    nuxt.options.app.rootAttrs.class = [nuxt.options.app.rootAttrs.class, "isolate"]
      .filter(Boolean)
      .join(" ");
    nuxt.options.app.head.style ??= [];
    nuxt.options.app.head.style.unshift({
      innerHTML: "@layer theme, base, components, utilities;",
      tagPriority: "critical",
    });
    addComponentsDir({ path: `${design}/components`, prefix: "S" });
    addImports({ from: `${design}/toast.ts`, name: "useToast", priority: 1 });
    addPluginTemplate({
      filename: "sarpbc-design.mjs",
      getContents: () => `import { defineNuxtPlugin } from "#app";
import { Icon, NuxtLink } from "#components";
import { DESIGN_ADAPTERS } from ${JSON.stringify(`${design}/adapters.ts`)};

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.provide(DESIGN_ADAPTERS, {
    icon: Icon,
    link: NuxtLink,
    translate: (message) => nuxtApp.$i18n.t(\`design.\${message}\`),
  });
});
`,
    });

    addComponentsDir({
      global: true,
      path: resolver.resolve("./runtime/components-mdc"),
      pathPrefix: false,
      prefix: "Sarp",
    });

    addImports({
      from: resolver.resolve("./runtime/composables/use-match-state-label"),
      name: "useMatchStateLabel",
    });

    nuxt.options.runtimeConfig.public.publicSiteUrl ??= "";

    const appLocales = new Set(
      (nuxt.options.i18n?.locales ?? []).map((locale) =>
        // oxlint-disable-next-line anti-slop/no-runtime-typeof -- @nuxtjs/i18n accepts a code or an object per locale
        typeof locale === "string" ? locale : locale.code,
      ),
    );

    nuxt.hook("i18n:registerModule", (register) => {
      register({
        langDir: resolver.resolve("./runtime/locales"),
        locales: Object.values(LOCALES).flatMap(({ code, file }) =>
          appLocales.has(code) ? [{ code, file }] : [],
        ),
      });
    });
  },
});
