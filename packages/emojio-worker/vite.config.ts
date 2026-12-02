import { cloudflare } from "@cloudflare/vite-plugin";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// One build, two outputs: the Worker (src/index.ts) and the home page (index.html, a Vue page).
export default defineConfig({ plugins: [vue(), cloudflare()] });
