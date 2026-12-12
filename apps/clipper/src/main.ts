// WARNING: load these stylesheets before any component CSS so their `@layer base, components` order holds.
import "@fontsource-variable/geist";
import "@sarpbc/design/tokens.css";
import "@sarpbc/design/public.css";
import "./styles.css";

import { createApp } from "vue";

import App from "./App.vue";
import { i18n } from "./i18n.ts";

addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

document.documentElement.lang = i18n.global.locale.value;

createApp(App).use(i18n).mount("#app");
