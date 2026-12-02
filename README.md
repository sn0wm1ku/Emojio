# Emojio

Emojio is a small side-scrolling platform game in which every graphic is an emoji. It ships as
an **MCP App**: an MCP server with one tool, `play-emojio`, that opens the game inside any host
that supports MCP Apps (for example Claude and Claude Desktop). It has two sample stages, Sunny
Meadow and Lava Cave.

This repository follows the [OSBR handbook](https://handbook.osbrjp.com). Where it departs from
the handbook, the departure and its reason are listed under [Deviations](#deviations).

## Run it

Requires Node.js 24 or newer (the server and tests run TypeScript directly) and pnpm.

```sh
pnpm install
pnpm dev        # builds the game page, then starts the MCP server on stdio
```

`pnpm dev` is also the command an MCP host or harness launches. It keeps stdout clean for the
protocol; the server's own log lines go to stderr. For example, in Claude Desktop's MCP server
configuration, replacing the path:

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

Then ask the assistant to "play Emojio" (optionally "on stage 2").

Emojio is a showcase of a game and a model talking to each other through an MCP server. The
game has no words of its own; the assistant is its voice, and its words appear in a speech
bubble inside the game.

1. `play-emojio` returns as soon as the game is on screen, with the controls and rules for the
   assistant to pass on in the user's language.
2. The assistant calls `await-emojio-event` with a `say` argument. The server hands those words
   to the game view, which is long-polling `next-emojio-speech` (a tool only the view may
   call), and the view shows them in the bubble.
3. The same call then waits for the game. A client that supports MCP Tasks (the 2025-11-25
   protocol) can run it as a task: it gets a task handle at once and the outcome arrives as the
   task's result. Any other client makes a plain call, which waits up to 50 seconds and is
   called again, up to 12 times in a row.
4. When the game reaches game over or all clear, the game view calls `report-emojio-event` on
   the server (also view-only). The wait ends with that outcome. After a game over the
   assistant calls `await-emojio-event` again with its encouragement. After all clear it calls
   `end-emojio` with a last line: the view never closes by itself, it closes when the model
   tells it to, leaving that line where the game was.
5. If nothing is waiting when the game ends, the view instead drafts a short line such as
   `🎮 Emojio · ALL CLEAR · 🏁 2/2 · 🪙 12 · ❤️ 2` in the user's message box (the MCP Apps
   `ui/message` request). Claude never sends such a message on its own; the user presses Send.

To play in a plain browser tab without an MCP host, run `pnpm play`.

Rules: bump 🎁 boxes from below for a coin or a 🧸. A teddy makes the athlete big, and a big
athlete survives one hit by shrinking. Anything burning or glowing red hurts, and so does
falling into a pit. There are two coin counters: the one on
screen counts the current stage and drops to zero when a life is lost; clearing a stage banks it
into the whole-game total, which is shown when both stages are cleared.

Controls: arrow keys or A/D to move, Space (or W, Z, Up) to jump, hold to jump higher, Enter to
start. On touch screens three on-screen buttons appear.

## Run it over HTTP (Cloudflare)

`packages/emojio-worker` serves the same tools over Streamable HTTP at `/mcp`, with no sign-in,
as a Cloudflare Worker. It uses Cloudflare's `cf` CLI, installed in the project.

| Command           | What it does                                                        |
| ----------------- | ------------------------------------------------------------------- |
| `pnpm dev:http`   | Builds the game page and serves the Worker at `localhost:8788/mcp`. |
| `pnpm run deploy` | Builds and deploys to the account named in `cloudflare.config.ts`.  |

Deploying needs `cf auth login` once (run `pnpm --filter emojio-worker exec cf auth login`), with
access to the sn0wm1ku account. To test a running server end to end, local or deployed:

```sh
cd packages/emojio
EMOJIO_HTTP_URL=http://localhost:8788/mcp node --test src/server/http.test.ts
```

Anyone who knows the URL can use the server. Each game gets a random id from `play-emojio`, and
the other tools only act on the game whose id they are given, so players do not hear each other.

## Checks

`sh scripts/ci.sh` is the one command for local checks and for CI. It installs from the lockfile,
fails on High or Critical dependency advisories, then runs `pnpm run check`: Prettier, ESLint,
the type check, the build, and the tests.

## Layout

| Path                          | Role                                                             |
| ----------------------------- | ---------------------------------------------------------------- |
| `packages/emojio/src/game/`   | The pure game core: rules, physics, level data, and its tests.   |
| `packages/emojio/src/view/`   | Browser adapter: canvas drawing and the DOM event shell.         |
| `packages/emojio/src/server/` | The MCP server core (`app.ts`), its stdio entry point and tests. |
| `packages/emojio-worker/`     | The Cloudflare Worker entry point and its room Durable Object.   |
| `packages/emojio/src/fp.ts`   | The hand-rolled `Option` and `Result` types.                     |
| `docs/`                       | Decision records (`docs/adr/`) and the risk register.            |
| `scripts/`                    | `ci.sh`, the single check command.                               |
| `outputs/`                    | Build output. Git-ignored and regenerated by `pnpm build`.       |

The game core imports nothing from the view or the server. `step(state, input)` returns the next
state and is the only place game rules live; the view and the server are thin shells around it.

## Design notes

**Test-suite shape: pyramid.** Small tests (no network, no disk, no sleep) are the bulk: they
exercise the game core, including a look-ahead bot that proves each stage can be finished
without losing a life. A minority of medium tests start the real server as a child process and
talk MCP to it over stdio, once directly and once through `pnpm dev`. There is no coverage
percentage gate.

**Security: ASVS Level 1.** The server handles no personal data, credentials, money or client
data, listens on no network port, and makes no outbound calls. Requirements on authentication,
sessions, access control, cryptography, file upload, SQL, CSRF/SSRF, TLS and response headers
are not applicable because none of those features exist. The one trust boundary is the tool
argument, validated by a strict schema (integer 1 to 2, unknown fields rejected). The game page
loads nothing from the network and builds no DOM from untrusted strings.

**Accessibility.** The page is semantic HTML with one `h1`; all copy (score, messages, help) is
real text rather than drawn on the canvas; every control is a `<button>` or a key; focus is
visible; there are no keyboard traps; light and dark colour schemes are honoured. Keyboard-only
operation was checked in Chrome. See the deviations for what is not met.

## Deviations

Each is a deliberate departure from the handbook, with its reason.

1. **`workloads/` and `databases/` are not created.** Nothing is deployed and there is no data
   store. Create them when a deployable workload or a database first exists.
2. **Mutation in the browser adapter.** `src/view/` turns off the `functional/immutable-data`
   lint rule because the canvas and DOM APIs are assignment-based. The app's only mutable value
   of its own is the event inbox in `src/view/main.ts`, where DOM callbacks hand events to the
   frame loop. Game state itself is never mutated.
3. **Library classes are instantiated** (`McpServer`, `StdioServerTransport`, `App`), as the
   style guide allows where a library requires it.
4. **The game is not playable with a screen reader.** It is a real-time action game drawn on a
   canvas; its state is announced (score line, start/game-over/win messages) but the action is
   not. This does not meet WCAG 2.2 AA for non-visual play. Screen-reader verification with
   VoiceOver has not been done by a person yet.
5. **Game motion stays on under `prefers-reduced-motion`.** Movement is the game, so it is
   treated as essential. The one decorative animation, the hazard flicker, does hold still.
6. **Rejected tool arguments are not logged.** The MCP SDK validates arguments and rejects bad
   calls before the tool handler runs, so the server's own log records accepted calls only.
7. **No CI, branch protection, dependency-update bot, pre-commit secrets scan, SBOM or
   containerised checks yet.** The repository has no remote. These are tracked as open items in
   `docs/risk-register.md`.
8. **Mutation in three server modules.** `src/server/file-rooms.ts` and
   `src/server/memory-room.ts` (who is waiting in a game's room) and `src/server/tasks.ts` (the
   task table) hold state across requests, which is what waiting means. The
   `functional/immutable-data` lint rule is off for those files only.
9. **One class in project code.** Cloudflare requires a Durable Object to be a class, so
   `GameRoom` in `packages/emojio-worker/src/index.ts` is one; it only forwards to functions.
10. **The HTTP server has no authentication and no rate limit**, by request. It stores no
    personal data. See R8 in `docs/risk-register.md`.
11. **MCP Tasks are implemented by hand, on the 2025-11-25 protocol.** The SDK ships the task
    types but no runtime, and has no server support for the newer Tasks extension. See
    `docs/adr/0002-game-events-and-tasks.md`.
12. **Brand types are not used.** Tile and pixel coordinates are both plain numbers; the two
    never meet outside `src/view/render.ts`.
