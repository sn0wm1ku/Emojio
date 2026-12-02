// A small test of the game page's styles against the MCP Apps design guidelines.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const page = readFileSync(new URL("../../mcp-app.html", import.meta.url), "utf8");

test("the page takes its background, text and font from the host's style tokens", () => {
  assert.match(page, /--color-page: var\(--color-background-primary,/);
  assert.match(page, /--color-text: var\(--color-text-primary,/);
  assert.match(page, /font-family: var\(--font-sans,/);
});

test("light and dark follow the theme the host sets, not only the system's", () => {
  // light-dark() obeys the color-scheme the view sets from the host's theme; a
  // prefers-color-scheme rule would ignore it.
  assert.match(page, /light-dark\(/);
  assert.doesNotMatch(page, /prefers-color-scheme/);
});
