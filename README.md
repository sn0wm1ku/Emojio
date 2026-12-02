# Emojio 🏃‍♀️

A small platform game drawn entirely with emoji, built to show **a game and an AI model reacting
to each other** through the [Model Context Protocol](https://modelcontextprotocol.io).

Emojio is an [MCP App](https://modelcontextprotocol.io/extensions/overview): an MCP server whose
tool opens a playable game inside the chat. The game is the prop. What it demonstrates is the
conversation around it:

- The game screen has **no words of its own**. The model is its host: it welcomes you, explains
  the controls, and its words appear in a speech bubble inside the game, in your language.
- When you run out of lives, the game tells the model, and the model **encourages you with a
  tip for that stage**.
- When you clear both stages, the model **congratulates you and closes the game window**.

Nothing in that exchange is typed by you. The game and the model talk through the server.

| The model welcomes you in the game                                                          | Sunny Meadow                                                                             |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| ![The model's welcome in a speech bubble over the title screen](docs/images/01-welcome.png) | ![The athlete running through Sunny Meadow](docs/images/02-sunny-meadow.png)             |
| **Lava Cave**                                                                               | **After a game over, a tip for that stage**                                              |
| ![The athlete running over lava in Lava Cave](docs/images/03-lava-cave.png)                 | ![The model's encouragement and tip after a game over](docs/images/04-game-over-tip.png) |

The speech-bubble text in these images is sample text of the kind the model writes; the game
itself shows no words.

## Try it

A public instance runs on Cloudflare, with no sign-in:

```
https://emojio.yukihime.cc/mcp
```

Add that URL as a custom connector in an MCP host that supports MCP Apps (for example Claude),
start a new chat, and say "play Emojio". It is a demo server with no uptime promise.

- Home page: <https://emojio.yukihime.cc>
- Privacy policy: <https://emojio.yukihime.cc/privacy>
- Support: <sn0wm1ku@yukihime.cc>, or open an issue in this repository

To play the game alone in a browser, without a model, see [Run it locally](#run-it-locally).

## How to play

|              |                                                                       |
| ------------ | --------------------------------------------------------------------- |
| **Move**     | Arrow keys, or A and D                                                |
| **Jump**     | Space (W, Z or Up also work). Hold it to jump higher.                 |
| **Start**    | The round ▶ button, or Enter                                          |
| **On touch** | The ◀ ▶ ▲ buttons under the game                                      |
| **Goal**     | Run right and reach the 🏁 flag. Two stages: Sunny Meadow, Lava Cave. |

- Land on critters to squash them.
- Bump 🎁 boxes from below for a coin or a 🧸 teddy. A teddy makes you big, and being big saves
  you from one hit.
- Anything burning or glowing red hurts. So does falling into a pit.
- You have 3 lives. Losing one resets the stage's coins; clearing a stage banks them.

## How the game and the model talk

```mermaid
sequenceDiagram
    participant M as Model
    participant S as Emojio server
    participant V as Game view

    M->>S: play-emojio
    S-->>M: game id, controls and rules
    Note over V: the host shows the game
    V->>S: next-emojio-speech (long-poll)
    M->>S: await-emojio-event (say: welcome)
    S-->>V: the words, shown in a bubble
    Note over M,S: the wait stays open while you play
    V->>S: report-emojio-event (game over)
    S-->>M: GAME OVER, with a tip to pass on
    M->>S: await-emojio-event (say: encouragement)
    V->>S: report-emojio-event (all clear)
    S-->>M: ALL CLEAR, coins and lives
    M->>S: end-emojio (say: congratulations)
    S-->>V: close, leaving the last line
```

| Tool                  | Called by | What it does                                                          |
| --------------------- | --------- | --------------------------------------------------------------------- |
| `play-emojio`         | Model     | Opens the game and returns a game id, the controls and the rules.     |
| `await-emojio-event`  | Model     | Shows `say` in the game's bubble, then waits for the next game event. |
| `end-emojio`          | Model     | Closes the game window, leaving a last line.                          |
| `report-emojio-event` | Game view | Reports game over or all clear.                                       |
| `next-emojio-speech`  | Game view | Long-polls for the model's next words.                                |

Details worth knowing:

- **The wait is a long poll.** `await-emojio-event` waits up to 50 seconds; with no event it
  returns "no event yet" and the model calls again, up to 12 times. A client that supports MCP
  Tasks can run it as a task instead (stdio server only).
- **Nothing is lost between two waits.** If the game ends in the moment between one wait
  returning and the next starting, the report is held and the next wait receives it.
- **Each game is private.** `play-emojio` issues a random id and every other tool acts only on
  that game, so players on a shared server do not hear each other.
- **There is a fallback.** If no model is waiting when the game ends, the view drafts a short
  line such as `🎮 Emojio · ALL CLEAR · 🏁 2/2 · 🪙 12 · ❤️ 2` in the chat input for you to send.

The reasoning, and what Claude Desktop was measured to do, is in
[`docs/adr/0002-game-events-and-tasks.md`](docs/adr/0002-game-events-and-tasks.md).

## Run it locally

Requires Node.js 24 or newer (the server and tests run TypeScript directly) and
[pnpm](https://pnpm.io).

```sh
pnpm install
```

| Command         | What it does                                                             |
| --------------- | ------------------------------------------------------------------------ |
| `pnpm play`     | Opens the game alone in a browser tab. No model, no MCP.                 |
| `pnpm dev`      | Builds the game page and starts the MCP server on stdio.                 |
| `pnpm dev:http` | Builds the game page and serves the HTTP server at `localhost:8788/mcp`. |

### As a local MCP server (stdio)

`pnpm dev` is the command an MCP host launches. It keeps stdout clean for the protocol and logs
to stderr. For Claude Desktop, add this to its MCP server configuration, replacing the path, then
quit and reopen the app:

```json
{
  "mcpServers": {
    "emojio": {
      "command": "pnpm",
      "args": ["--dir", "<path-to-this-repository>", "dev"]
    }
  }
}
```

## Deploy your own (Cloudflare)

`packages/emojio-worker` serves the same tools over Streamable HTTP at `/mcp` as a Cloudflare
Worker, with one Durable Object per game. The same Worker serves the home page (a small Vue
page in `src/site/`, built by Vite into static assets) and the privacy policy at `/privacy`. It uses Cloudflare's
[`cf` CLI](https://developers.cloudflare.com/cf/), installed in the project.

1. In `packages/emojio-worker/cloudflare.config.ts`, put your own account id (or set
   `CLOUDFLARE_ACCOUNT_ID`), and replace `domains` with a hostname in a zone you own. To use
   the free `workers.dev` address instead, remove `domains` and set `workersDev: true`.
2. Sign in once: `pnpm --filter emojio-worker exec cf auth login`
3. Deploy: `pnpm run deploy`

The server has **no authentication and no rate limit**: anyone with the URL can use it. It
stores nothing and handles no personal data.

To test a running server end to end, local or deployed:

```sh
cd packages/emojio
EMOJIO_HTTP_URL=http://localhost:8788/mcp node --test src/server/http.test.ts
```

## Development

```sh
pnpm run format    # Prettier
pnpm run check     # Prettier, ESLint, type check, build and tests, for both packages
sh scripts/ci.sh   # frozen install, dependency audit, then check
```

| Path                           | Role                                                             |
| ------------------------------ | ---------------------------------------------------------------- |
| `packages/emojio/src/game/`    | The pure game core: rules, physics, level data, and its tests.   |
| `packages/emojio/src/view/`    | Browser adapter: canvas drawing and the DOM event shell.         |
| `packages/emojio/src/server/`  | The MCP server core (`app.ts`), its stdio entry point and tests. |
| `packages/emojio-worker/`      | The Cloudflare Worker entry point and its room Durable Object.   |
| `docs/`                        | Decision records (`docs/adr/`) and the risk register.            |
| `AGENTS.md`, `.claude/skills/` | Instructions and procedures for coding agents.                   |

- **One core, two hosts.** `app.ts` holds the tools and their wording and knows nothing about
  how it is hosted. The stdio entry point and the Worker both build from it.
- **The game core is pure.** `step(state, input)` returns the next state and is the only place
  game rules live. It runs at a fixed 60 steps per second.
- **Functional style throughout:** no classes, no mutation, failures as values. ESLint enforces
  it; the exceptions are listed below.
- **Tests.** Mostly small tests of the game core, including a look-ahead bot that proves each
  stage can be finished without losing a life. Medium tests start the real server as a child
  process and talk MCP to it. One large test plays both parts against a running HTTP server.

This repository follows the [OSBR handbook](https://handbook.osbrjp.com).

## Licence

[MIT](LICENSE).

## Design notes

**Security: ASVS Level 1.** The server handles no personal data, credentials or money, stores
nothing, and makes no outbound calls. The trust boundaries are the tool arguments, each
validated by a strict schema with unknown fields rejected, and the model's words, which the
view shows as text and never as HTML. The game page loads nothing from the network. The HTTP
server is deliberately open; see R8 in [`docs/risk-register.md`](docs/risk-register.md).

**Accessibility.** The page is semantic HTML with one `h1`; score and status are real text
rather than drawn on the canvas; every control is a `<button>` or a key; focus is visible;
there are no keyboard traps; light and dark colour schemes are honoured. Keyboard-only operation
was checked in Chrome. See the deviations for what is not met.

## Deviations

Each is a deliberate departure from the handbook, with its reason.

1. **`workloads/` and `databases/` are not created.** The one deployable workload lives in
   `packages/emojio-worker`, beside the package it shares code with, and there is no data store.
2. **Mutation in the browser adapter.** `src/view/` turns off the `functional/immutable-data`
   lint rule because the canvas and DOM APIs are assignment-based. Game state itself is never
   mutated.
3. **Library classes are instantiated** (`McpServer`, `StdioServerTransport`, `App`), as the
   style guide allows where a library requires it.
4. **The game is not playable with a screen reader.** It is a real-time action game drawn on a
   canvas; its state is announced but the action is not. This does not meet WCAG 2.2 AA for
   non-visual play. Screen-reader verification with VoiceOver has not been done by a person yet.
5. **Game motion stays on under `prefers-reduced-motion`.** Movement is the game, so it is
   treated as essential. The decorative animations (hazard flicker, grow effect) do hold still.
6. **Rejected tool arguments are not logged.** The MCP SDK validates arguments and rejects bad
   calls before the tool handler runs, so the server's own log records accepted calls only.
7. **No CI, branch protection, dependency-update bot, pre-commit secrets scan, SBOM or
   containerised checks yet.** These are tracked as open items in `docs/risk-register.md`.
8. **Mutation in three server modules.** `file-rooms.ts` and `memory-room.ts` (who is waiting
   in a game's room) and `tasks.ts` (the task table) hold state across requests, which is what
   waiting means. The `functional/immutable-data` lint rule is off for those files only.
9. **One class in project code.** Cloudflare requires a Durable Object to be a class, so
   `GameRoom` in `packages/emojio-worker/src/index.ts` is one; it only forwards to functions.
10. **The HTTP server has no authentication and no rate limit**, by choice, for an open demo.
11. **MCP Tasks are implemented by hand, on the 2025-11-25 protocol,** and only on the stdio
    server. The SDK ships the task types but no runtime.
12. **Brand types are not used.** Tile and pixel coordinates are both plain numbers; the two
    never meet outside `src/view/render.ts`.
