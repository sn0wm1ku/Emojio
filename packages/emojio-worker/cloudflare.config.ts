import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  // The sn0wm1ku Cloudflare account. CLOUDFLARE_ACCOUNT_ID overrides it.
  accountId: "fc8748feecf4223ae28b82c1e65417fa",
  worker: {
    name: "emojio",
    compatibilityDate: "2026-11-27",
    entrypoint,
    // Served on the custom domain only; the workers.dev address is switched off.
    domains: ["emojio.yukihime.cc"],
    workersDev: false,
    // The home page (index.html and what it loads) is built by Vite and served as static
    // assets. Any other address goes to the Worker: /mcp, /privacy, or a 404.
    assets: { notFoundHandling: "none" },
    exports: {
      // One room per game. Rooms keep their state in memory; SQLite is the storage engine
      // Cloudflare requires for new classes.
      GameRoom: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      ROOMS: bindings.durableObject({ worker: "emojio", exportName: "GameRoom" }),
    },
    observability: { enabled: true },
  },
});
