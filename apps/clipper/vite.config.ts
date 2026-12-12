import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  clearScreen: false,
  plugins: [vue()],
  server: { watch: { ignored: ["**/src-tauri/**"] } },
});
