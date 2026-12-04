---
name: emojio-dev
description: Procedures for developing Emojio, the emoji platformer MCP App. Use when testing a change in Claude Desktop, when the model and the game stop reacting to each other (words missing from the bubble, an event landing in the chat input box, the window not closing), when reading the MCP server log, when changing a tool or its wording, or when running or deploying the Cloudflare Worker.
---

# Developing Emojio

Emojio shows a game and a model reacting to each other. Most problems are in the hand-offs
between three parties: the model, the server, and the game view. Find which hand-off broke
before changing code.

## The loop

1. Model calls `play-emojio`. The result carries `GAME ID: <uuid>`. The host shows the view.
2. The view reads the game id from that tool result and starts long-polling
   `next-emojio-speech`.
3. Model calls `await-emojio-event` with the id and a `say`. The words go to the view's bubble.
   The call then waits up to 50 seconds for a game event. If no view takes the words within the
   grace period, it returns NOT SHOWN at once instead: the model writes the words in the chat and
   ends its turn.
4. No event: the result says NO EVENT YET and the model calls again (up to 12 times).
5. Game over or all clear: the view calls `report-emojio-event`. The model's wait returns it.
6. After GAME OVER the model calls `await-emojio-event` again with encouragement. After ALL
   CLEAR it calls `end-emojio`, and the view closes when it receives that.

Both sides wait by re-calling, which leaves short gaps. A post that lands in a gap is held for
a grace period (15 s for the model, 10 s for the view) and the next wait picks it up.

## Test a change in Claude Desktop

1. `pnpm run check` must pass.
2. Quit Claude Desktop completely with Cmd+Q, then reopen it. Closing the window, or asking
   Claude to reload, keeps the old server process and its old tool list.
3. Start a new chat and ask to play Emojio.
4. Read the log (next section) instead of guessing from the screen.

The stdio server is configured in `claude_desktop_config.json` (the app's settings have a
button that opens it). The custom-connector dialog accepts remote URLs only; use it for the
deployed Worker.

## Read the server log

Claude Desktop writes `~/Library/Logs/Claude/mcp-server-emojio.log`. The server logs one JSON
object per line to stderr, which lands there. Find the last `Initializing server` line and read
from it. What to look for:

| Line                                                 | Meaning                                                                                  |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| two `{"event":"started"}` lines                      | Claude Desktop runs two copies: model lane, view lane                                    |
| `"tool":"await-emojio-event" ... "bubbleShown":true` | The view received the model's words                                                      |
| `"bubbleShown":false`                                | No view was listening: check the game id hand-off                                        |
| `"event":"game_event" ... "delivered":true`          | The model's wait received the event                                                      |
| `"delivered":false`                                  | Nobody waited within the grace period; the view then drafts a line in the chat input box |
| `"asTask":false`                                     | The host made a plain call, not an MCP task (normal)                                     |

Compare timestamps: an event reported a second after a wait returned is the gap case.

## What Claude Desktop does (measured, 2026-12)

- Runs two copies of a stdio server, so memory is not shared between the model's calls and the
  view's calls. That is why rooms are files on disk for stdio.
- Never asks for an MCP task; the wait is always a plain call.
- Does not show text the model writes before a tool call in the same turn. Anything the user
  must see during play goes through `say`.
- Ignores a view's `requestTeardown`. The view clears itself when told to close.
- `ui/message` only drafts text in the user's input box; it is the fallback, not the channel.
- Allows the view to call server tools marked `visibility: ["app"]`.

Re-measure when the host updates; record changes in `docs/adr/0002-game-events-and-tasks.md`.

## Change a tool or its wording

1. Load the `harness-engineering` skill.
2. Edit `packages/emojio/src/server/app.ts`. A tool **description** only says what the tool
   does; instructions to the model go in **results**. Every result must say what happened and
   the one next action. Keep "in the user's language" and the `say` hint.
3. Update the assertions in `server.test.ts` that match on the wording.
4. Wording only proves itself in a real host: do the Claude Desktop test above.

## Run and deploy the Worker

Uses Cloudflare's `cf` CLI, installed in the project (there is no global `cf`).

1. Local: `pnpm dev:http`, then from `packages/emojio`:
   `EMOJIO_HTTP_URL=http://localhost:8788/mcp node --test src/server/http.test.ts`
   Use `localhost`, not `127.0.0.1`.
2. Sign in once: `pnpm --filter emojio-worker exec cf auth login`. Check the login can see the
   account in `cloudflare.config.ts` with `cf auth whoami`.
3. Preview: `pnpm --filter emojio-worker exec cf deploy --dry-run`.
4. Deploy: `pnpm run deploy`. It publishes a public, unauthenticated URL, so get the owner's
   approval first.
5. Run the HTTP test against the deployed `/mcp` URL. In the first seconds after a first
   deploy some requests answer "No Workers script was found"; run it again.

## Add a stage, enemy or item

1. Level data is in `src/game/levels.ts` (10-column segments, one character per tile).
2. Rules go in `step` in `src/game/game.ts`, drawing in `src/view/render.ts`.
3. The look-ahead bot in `game.test.ts` must still finish every stage without losing a life.
4. Add the stage's tip to `TIPS` in `app.ts`.
