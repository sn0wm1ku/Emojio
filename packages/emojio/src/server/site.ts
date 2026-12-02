// The privacy policy the HTTP server shows at /privacy. A plain string: no scripts, nothing
// loaded from the network, readable without JavaScript. No Node or Cloudflare APIs.
// (The home page is a Vue page in packages/emojio-worker.)
// Every statement in the policy describes what the code in this repository does; change the
// code and the policy together.
import { CONTACT_EMAIL, REPOSITORY_URL } from "../site-content.ts";
import { MAX_SPEECH } from "./ports.ts";

export const POLICY_DATE = "2 December 2026";

// The same sky, ink and rounded headings as the home page.
const STYLE = `
  :root { color-scheme: light; --ink: #14202b; --soft: #44566a; --sky: #dff2ff;
    --paper: #ffffff; --line: #b9d9ee; --grass: #0f8f2c; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--sky); color: var(--ink);
    font: 1.0625rem/1.65 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 44rem; margin: 2rem auto 4rem; padding: 2.5rem 2rem; background: var(--paper);
    border-radius: 1.5rem; }
  @media (max-width: 46rem) { main { margin: 0; border-radius: 0; padding: 2rem 1.25rem; } }
  h1, h2 { font-family: ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", system-ui,
    sans-serif; line-height: 1.2; }
  h1 { font-size: 2.25rem; margin: 0 0 0.5rem; }
  h2 { font-size: 1.3rem; margin: 2.25rem 0 0.5rem; }
  p, ul { margin: 0 0 1rem; }
  li { margin-bottom: 0.35rem; }
  a { color: var(--grass); font-weight: 600; }
  a:focus-visible { outline: 3px solid var(--grass); outline-offset: 2px; border-radius: 2px; }
  .lede { font-size: 1.2rem; color: var(--soft); }
  nav { display: flex; flex-wrap: wrap; gap: 0.5rem 1.5rem; margin-top: 3rem; padding-top: 1.25rem;
    border-top: 2px solid var(--line); }
`;

// The favicon is an inline emoji, so the page asks the server for nothing else.
const ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E" +
  "%3Ctext y='.9em' font-size='90'%3E%F0%9F%8F%83%E2%80%8D%E2%99%80%EF%B8%8F%3C/text%3E%3C/svg%3E";

export const privacyPage = (): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Emojio privacy policy</title>
<meta name="description" content="What the Emojio demonstration server does and does not do with data.">
<link rel="icon" href="${ICON}">
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>Privacy policy</h1>
<p class="lede">Emojio has no accounts, asks for no personal information, and stores nothing.</p>
<p>Last updated ${POLICY_DATE}. This policy covers the Emojio server at this address and the
game it serves. It is operated by sn0wm1ku as a free demonstration.</p>

<h2>What Emojio does not do</h2>
<ul>
<li>It has no sign-in and no accounts, and it does not ask who you are.</li>
<li>It sets no cookies and uses no analytics, advertising or tracking.</li>
<li>It has no database. Nothing about a game is written to storage.</li>
<li>It does not sell, share or use any data for training.</li>
<li>It does not read your conversation. It receives only what the tools below are given.</li>
</ul>

<h2>What passes through while you play</h2>
<p>To let the game and the model react to each other, the server relays three things between
them and holds them in memory only while your game is open:</p>
<ul>
<li>a random game id, issued when the game opens, which identifies the game and not you;</li>
<li>the text the model writes for the game's speech bubble (at most ${MAX_SPEECH}
characters);</li>
<li>the game's outcome: game over or all clear, the stage, your coins and your lives.</li>
</ul>
<p>These are discarded when the game's room goes idle. If you type personal information into
your chat and the model repeats it in the bubble text, it passes through in the same way and is
not kept.</p>

<h2>Logs</h2>
<p>The server runs on Cloudflare Workers. Emojio writes a log line for each tool call containing
the tool name, the game id, the length of the bubble text (not the text itself) and the game's
outcome. Cloudflare also records standard request details for every request, such as the time,
the address requested and the caller's IP address and user agent. When you play through an AI
host, those requests come from the host's servers, not from your device. If you open this
website in a browser, they come from your browser. Logs are used only to operate and debug the
service, are kept by Cloudflare for a limited time, and are covered by
<a href="https://www.cloudflare.com/privacypolicy/">Cloudflare's privacy policy</a>.</p>

<h2>Your AI host</h2>
<p>The host you play in (for example Claude) handles your conversation under its own privacy
policy. Emojio has no access to it.</p>

<h2>Children</h2>
<p>Emojio is a technical demonstration for people who use AI hosts and connectors. It is not
directed at children. It collects no information from anyone, of any age.</p>

<h2>Changes and contact</h2>
<p>If this policy changes, the date above changes with it. The server's source code is public,
so every statement here can be checked in the
<a href="${REPOSITORY_URL}">repository</a>. Questions and requests:
<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>

<nav aria-label="Site">
<a href="/">Emojio home</a>
<a href="${REPOSITORY_URL}">Source on GitHub</a>
<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>
</nav>
</main>
</body>
</html>
`;

// Headers for the policy page: no scripts, nothing from other origins, no framing.
export const PAGE_HEADERS: Readonly<Record<string, string>> = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; " +
    "form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "public, max-age=300",
};
