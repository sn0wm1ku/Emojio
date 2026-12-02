// The public pages the HTTP server shows to a person: a home page and a privacy policy.
// Plain strings, no scripts, nothing loaded from the network. No Node or Cloudflare APIs.
// Every statement in the privacy policy describes what the code in this repository does;
// change the code and the policy together.
import { STAGES } from "../game/levels.ts";
import { MAX_SPEECH } from "./ports.ts";

export const REPOSITORY_URL = "https://github.com/sn0wm1ku/Emojio";
export const CONTACT_EMAIL = "sn0wm1ku@yukihime.cc";
export const POLICY_DATE = "2 December 2026";

// Prompts a person can paste into a chat with the connector switched on.
export const EXAMPLE_PROMPTS: readonly string[] = [
  "Let's play Emojio.",
  "Open Emojio on stage 2, and explain the controls in Japanese.",
  "I want to try Emojio again. Cheer me on if I lose.",
];

const STYLE = `
  :root { color-scheme: light dark; --ink: #1c1b22; --paper: #fbfaf7; --soft: #5d5a66;
    --line: #d9d5cc; --accent: #0b6e4f; }
  @media (prefers-color-scheme: dark) {
    :root { --ink: #ecebf2; --paper: #17161c; --soft: #a9a6b5; --line: #3a3844; --accent: #6fd3a8; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink);
    font: 1.0625rem/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 42rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
  h1 { font-size: 2rem; line-height: 1.2; margin: 0 0 0.5rem; }
  h2 { font-size: 1.25rem; margin: 2.25rem 0 0.5rem; }
  p, ul, ol { margin: 0 0 1rem; }
  li { margin-bottom: 0.35rem; }
  a { color: var(--accent); }
  a:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  code { font: 0.95em ui-monospace, "SF Mono", Menlo, monospace; overflow-wrap: anywhere; }
  .lede { font-size: 1.2rem; color: var(--soft); }
  .scene { font-size: 2rem; letter-spacing: 0.15em; margin: 1.5rem 0; }
  .address { display: block; padding: 0.75rem 1rem; border: 1px solid var(--line);
    border-radius: 0.5rem; }
  footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--line);
    color: var(--soft); font-size: 0.95rem; }
`;

// The favicon is an inline emoji, so the page asks the server for nothing else.
const ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E" +
  "%3Ctext y='.9em' font-size='90'%3E%F0%9F%8F%83%E2%80%8D%E2%99%80%EF%B8%8F%3C/text%3E%3C/svg%3E";

const page = (title: string, description: string, body: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="icon" href="${ICON}">
<style>${STYLE}</style>
</head>
<body>
<main>
${body}
<footer>
<p><a href="/">Emojio</a> · <a href="/privacy">Privacy</a> ·
<a href="${REPOSITORY_URL}">Source on GitHub</a> ·
<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
</footer>
</main>
</body>
</html>
`;

const item = (text: string): string => `<li>${text}</li>`;

export const homePage = (origin: string): string =>
  page(
    "Emojio: a game and an AI model reacting to each other",
    "Emojio is an emoji platform game served as an MCP App, built to show a game and an AI model talking to each other.",
    `<h1>Emojio</h1>
<p class="lede">A small platform game drawn entirely with emoji, built to show a game and an AI
model reacting to each other.</p>
<p class="scene" aria-hidden="true">🏃‍♀️ 🎁 🧸 🐌 🌵🔥 🏁</p>
<p>Emojio is an MCP App: a server whose tool opens a playable game inside your chat. The game
screen has no words of its own. The model is its host: it welcomes you and explains the controls
in your language, in a speech bubble inside the game. When you run out of lives it encourages
you with a tip, and when you clear both stages (${STAGES.map((stage) => stage.name).join(" and ")})
it congratulates you and closes the game.</p>

<h2>Connect</h2>
<p>Add this address as a custom connector in an MCP host that supports MCP Apps, such as
Claude. It needs no sign-in.</p>
<p><code class="address">${origin}/mcp</code></p>
<p>Then start a new chat and try one of these:</p>
<ul>
${EXAMPLE_PROMPTS.map((prompt) => item(`“${prompt}”`)).join("\n")}
</ul>

<h2>How to play</h2>
<ul>
<li>Move with the arrow keys, or A and D. Jump with Space; hold it to jump higher.</li>
<li>Run right and reach the 🏁 flag. Land on critters to squash them.</li>
<li>Bump 🎁 boxes from below for a coin or a 🧸 teddy. A teddy makes you big, and being big
saves you from one hit.</li>
<li>Anything burning or glowing red hurts. So does falling into a pit. You have 3 lives.</li>
</ul>

<h2>Tools</h2>
<ul>
<li><code>play-emojio</code> opens the game.</li>
<li><code>await-emojio-event</code> shows the model's words in the game, then waits for game
over or all clear.</li>
<li><code>end-emojio</code> closes the game window.</li>
</ul>
<p>Two more tools are used only by the game itself, to report an outcome and to receive the
model's words.</p>

<h2>Help and troubleshooting</h2>
<ul>
<li><strong>The game does not appear.</strong> Your host must support MCP Apps. Switch the
connector on for the conversation, then ask again in a new chat.</li>
<li><strong>The keys do nothing.</strong> Click the game once so it has keyboard focus.</li>
<li><strong>The model stays silent after the game ends.</strong> A short line appears in your
message box instead; press Send.</li>
</ul>
<p>Questions, problems and bug reports: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>,
or open an issue on <a href="${REPOSITORY_URL}/issues">GitHub</a>. The full documentation and
source code are in the <a href="${REPOSITORY_URL}">repository</a>, under the MIT licence.</p>
<p>This is a free demonstration with no uptime promise.</p>`,
  );

export const privacyPage = (): string =>
  page(
    "Emojio privacy policy",
    "What the Emojio demonstration server does and does not do with data.",
    `<h1>Privacy policy</h1>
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
<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>`,
  );

// Headers for both pages: no scripts, nothing from other origins, no framing.
export const PAGE_HEADERS: Readonly<Record<string, string>> = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; " +
    "form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "public, max-age=300",
};
