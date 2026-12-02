import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// MCP App views run in a sandboxed iframe with a deny-by-default CSP, so the page is built
// as one self-contained HTML file. Output goes to the repository's outputs/ directory.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    outDir: "../../outputs/emojio",
    emptyOutDir: true,
    rollupOptions: { input: "mcp-app.html" },
  },
});
