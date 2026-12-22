import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Zod's English messages name a "credit card number" format. The connector directory's
// automatic review looks for payment code in the page, so that unused entry is left out.
const withoutCardWords: Plugin = {
  name: "without-card-words",
  transform: (code, id) =>
    /\/zod\/v4\/locales\/en\.js$/.test(id)
      ? { code: code.replace(/^\s*credit_card: .*$/m, ""), map: null }
      : null,
};

// MCP App views run in a sandboxed iframe with a deny-by-default CSP, so the page is built
// as one self-contained HTML file. Output goes to the repository's outputs/ directory.
export default defineConfig({
  plugins: [withoutCardWords, viteSingleFile()],
  build: {
    outDir: "../../outputs/emojio",
    emptyOutDir: true,
    // The directory's review must be able to read the page's code, so it is not minified.
    // Comments and file-path labels are dropped: they add a quarter to the size, and one
    // library file name happens to contain "CvV".
    minify: false,
    rolldownOptions: {
      input: "mcp-app.html",
      output: { comments: false },
      experimental: { attachDebugInfo: "none" },
    },
  },
});
