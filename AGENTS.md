# Emojio: instructions for coding agents

Emojio is a showcase of a game and a model reacting to each other through MCP. The game is the
prop; the interaction is the product. Read `README.md` for how to run it and
`docs/adr/` for why it is built this way.

## What matters most

- **The model hosts the game.** The game screen has no words of its own. What the model says
  appears in a speech bubble in the game; game events come back to the model as tool results;
  the model closes the game window. Keep text off the game screen.
- **Tool descriptions and results are part of the product.** A description says what the tool
  does and nothing about how the model should behave (a connector-directory rule, enforced by a
  test). The coaching lives in tool **results**: each says what happened and exactly what to
  do next, in the user's language. A change to that wording is a behaviour change: update the
  tests that match on it.
- **The home page is a Vue page** in `packages/emojio-worker/src/site/`, served as static
  assets. It is laid out like the game (sky, ground tiles, then the cave) and loads nothing
  from other sites: no web fonts, no analytics, images bundled with it.
- **The privacy policy describes the code.** `packages/emojio/src/server/site.ts` holds the
  policy, served without JavaScript. If a change makes the server keep, log or send anything new, change the policy in
  the same commit.
- **The view never acts on its own timer.** It reports events and waits to be told.

## Layout

| Path                                  | Role                                                        |
| ------------------------------------- | ----------------------------------------------------------- |
| `packages/emojio/src/game/`           | Pure game core. `step(state, input)` holds every game rule. |
| `packages/emojio/src/view/`           | Canvas drawing and the DOM shell. No game rules.            |
| `packages/emojio/src/server/app.ts`   | The MCP server core: tools and wording, host-independent.   |
| `packages/emojio/src/server/ports.ts` | The `Room` port and the shared schemas.                     |
| `packages/emojio/src/server/main.ts`  | stdio entry point; rooms are files (`file-rooms.ts`).       |
| `packages/emojio-worker/src/index.ts` | Cloudflare Worker entry point; one Durable Object per game. |

`app.ts`, `ports.ts` and `memory-room.ts` must not import Node or Cloudflare APIs: both hosts
build from them.

## Commands

| Command            | Use                                                              |
| ------------------ | ---------------------------------------------------------------- |
| `pnpm dev`         | The stdio server. Prints nothing but MCP on stdout.              |
| `pnpm play`        | The game alone in a browser tab.                                 |
| `pnpm dev:http`    | The Worker locally at `http://localhost:8788/mcp`.               |
| `pnpm run format`  | Prettier. Run before `check`.                                    |
| `pnpm run check`   | Prettier, ESLint, type check, build and tests for both packages. |
| `sh scripts/ci.sh` | Frozen install, dependency audit, then `check`. Run before done. |
| `pnpm run deploy`  | Deploys the Worker. Public and unauthenticated: ask first.       |

## Code rules

- Pure functional style: no classes, no `let`, no loops, no mutation. ESLint enforces it. The
  exceptions are listed under "Deviations" in `README.md`; do not add one without recording it.
- Expected failures are values (`Result`, `Option` in `src/fp.ts`), with errors as an array.
  Throw only for programmer bugs. Catch only at the IO boundary.
- Validate every tool argument with a strict zod schema. Text from the model is shown as text,
  never as HTML.
- Every behaviour change comes with a test. Name tests as sentences about behaviour.
- Emoji are drawn at different sizes on purpose, and some face right (`DRAWN_FACING_RIGHT` in
  `render.ts`). Check a glyph's direction on screen before mirroring it.

## Standards and skills this project was built with

- **OSBR engineering handbook**, https://handbook.osbrjp.com. Read pages as raw `.md`, starting
  from `/llms.txt`. Departures from it are listed in `README.md` with reasons, and open risks in
  `docs/risk-register.md`.
- **`harness-engineering`** skill: before changing a tool, its description, a result the model
  reads, or the wait and retry logic.
- **`cloudflare:cloudflare`, `cloudflare:cf-cli`, `cloudflare:durable-objects`** skills: before
  changing `packages/emojio-worker`. This project uses the `cf` CLI, not Wrangler.
- **`.claude/skills/emojio-dev`** in this repository: the step-by-step procedures for testing
  in Claude Desktop, reading its logs, and deploying.

## Verify, do not assume

The MCP SDK, MCP Apps and the `cf` CLI are all young and change quickly. Read the installed
type declarations or the official docs before relying on an API. What a host really does is
learned from its logs, not from the specification; the findings so far are in
`docs/adr/0002-game-events-and-tasks.md`.
