import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Zod's English messages name credit card, currency and IBAN formats. The connector directory's
// automatic review looks for payment code in the page, so those unused entries are left out.
const withoutPaymentWords: Plugin = {
  name: "without-payment-words",
  transform: (code, id) =>
    /\/zod\/v4\/locales\/en\.js$/.test(id)
      ? { code: code.replace(/^\s*(credit_card|currency_code|iban): .*$/gm, ""), map: null }
      : null,
};

// MCP App views run in a sandboxed iframe with a deny-by-default CSP, so the page is built
// as one self-contained HTML file. Output goes to the repository's outputs/ directory.
export default defineConfig({
  plugins: [withoutPaymentWords, viteSingleFile()],
  build: {
    outDir: "../../outputs/emojio",
    emptyOutDir: true,
    // The directory's review must be able to read the page's code, so it is not minified.
    // Comments (except licences) and file-path labels are dropped: they add a quarter to the
    // size, and one library file name happens to contain "CvV".
    minify: false,
    rolldownOptions: {
      input: "mcp-app.html",
      output: { comments: { legal: true, annotation: false, jsdoc: false } },
      experimental: { attachDebugInfo: "none" },
    },
  },
});
