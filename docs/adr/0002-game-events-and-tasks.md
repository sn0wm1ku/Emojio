# ADR 0002: Game events reach the model through a waiting tool that can run as an MCP task

- Status: Accepted
- Date: 2026-12-02

## Context

The game screen shows almost no text. The assistant is the game's voice: it invites the user,
explains the controls, and reacts when the game ends, in the user's language. For that, a game
event has to reach the model without the user typing.

What was checked, and what it showed:

- **A chat message from the view (`ui/message`) does not reach the model on its own in Claude.**
  Claude's documentation says it "acts on a message only with the user's agreement": the text
  is placed in the user's message box for them to send.
- **A task's status updates do not reach the model either.** Status messages and status
  notifications go to the host application. Only a tool's or task's result enters the model's
  context.
- **The SDK has no task runtime.** `@modelcontextprotocol/server` 2.4.0 (the latest) exports the
  2025-11-25 task types, described in its own source as "wire vocabulary with no SDK runtime".
  The newer Tasks extension (`io.modelcontextprotocol/tasks`, 2026-07-28) has a client package,
  `@modelcontextprotocol/ext-tasks`, and no server support.

## Decision

**Three tools.**

- `play-emojio` opens the game and returns at once, so the assistant can invite the user.
- `await-emojio-event` waits for the game and returns its outcome. It is the long-running tool
  and the only one that may run as a task (`execution.taskSupport: "optional"`).
- `report-emojio-event` is called by the game view when the game ends. It is hidden from the
  model (`visibility: ["app"]`) and its arguments are validated by a strict schema.

**One result per wait, in a loop.** A task returns one result, so each game event ends one
wait. After a game over, the tool result tells the model to call `await-emojio-event` again.
The loop is bounded by game events, not by a timer.

**Tasks on the 2025-11-25 protocol, written by hand** in `src/server/tasks.ts`: `tasks/get`,
`tasks/result`, `tasks/cancel`, `tasks/list`, and a status notification on completion. The
server's default protocol is 2025-11-25, which is what these methods belong to.

**A plain call still works.** A client that does not ask for a task gets an ordinary tool call
that waits up to 50 seconds, under the SDKs' default 60-second request timeout.

**Every ending is distinct.** A wait ends as GAME OVER, ALL CLEAR, or NO EVENT YET (timed out
or cancelled), and each says what the model should do next. A cancelled task reports
`cancelled`; a task past its 30-minute time-to-live is forgotten.

**Fallback.** If nobody is waiting when the game ends, the view drafts a short, nearly wordless
line in the user's message box with `ui/message`.

## Consequences

- With an "optional" tool, running it as a task is the client's choice. The official Tasks
  client does not ask for one unless told to prefer it.
- A tool handler is not shown whether its caller asked for a task, so `tasks.ts` watches the
  transport's incoming messages for the `task` field. This relies on `Transport.onmessage`.
- Tasks are held in memory. They do not survive a server restart.
- If the server moves to the 2026-07-28 protocol, this implementation stops applying: that
  protocol removes these methods from the core and expects the Tasks extension instead.
- Not verified in a real host: whether Claude Desktop runs the wait as a task, whether it lets
  the model speak before the wait finishes, and whether the game view may call a server tool.

## Amendment: what Claude Desktop actually does (2026-12-02)

Read from Claude Desktop's own log for this server on the first host runs:

- **It starts two copies of the server.** One takes the model's tool calls, the other the game
  view's. A wait held in one process's memory never met a report arriving in the other, so
  every event came back "undelivered". The meeting point is now a small directory on disk
  (`src/server/events.ts`): the latest event in `event.json`, plus one marker file per active
  wait. Its location is the system temporary directory, or `EMOJIO_STATE_DIR`.
- **It makes a plain call, not a task** (`"asTask": false`), and reports the 2025 protocol
  ("Era probe verdict: legacy"). A game outlasts one 50-second call, so an empty wait now
  tells the model to call again. The server bounds this at 12 waits in a row (10 minutes).
- **The game view may call a server tool.** `report-emojio-event` arrives.

Consequence: events are visible to every copy of the server run by the same user, so two
games open at once would hear each other's outcome.

## Amendment: the model speaks through the game (2026-12-02)

Seen on the next host run: Claude Desktop does not show the user what the model writes while
its turn is still open on a tool call. The model's how-to-play, written before the wait, never
appeared. To hear a game event without a click the turn must stay open, and to be read in the
chat the turn must end; with no task support in the host, both cannot hold.

Decision, for a showcase whose point is the game and the model interacting:

- `await-emojio-event` takes a `say` argument (plain text, at most 600 characters). The server
  posts it to a second channel, `speech`.
- The game view long-polls a view-only tool, `next-emojio-speech`, passing the id of the words
  it already shows, and puts new words in a speech bubble as text (never as HTML). Each poll
  lasts up to 30 seconds, under Claude's 45-second limit for a view's tool call.
- `play-emojio` clears the speech channel, so a new game does not open on the last game's words.
- After all clear the model ends its turn with a chat message, which is visible because
  nothing is waiting any more, and the view asks the host to close it.

Consequence: the "nearly wordless screen" now shows words, but only ones the model wrote for
this user. The model's turn stays open while the user plays, so the user cannot chat with it
until the game ends or the wait limit is reached.

## Amendment: the model closes the game, and hosts it (2026-12-02)

- **Closing is the model's move.** Claude Desktop ignores a view's request to be unmounted, and
  the view closing itself on a timer hid the interaction. The model now calls `end-emojio`
  after all clear; the server posts a close instruction on the `speech` channel, and the view,
  on receiving it, stops the game, removes the game screen and every button, and leaves the
  model's last line. If no view is listening, the tool says so instead of claiming success.
- **Tool descriptions coach the performance.** Since the model's manner is part of what is
  being shown, the descriptions and results say how to host: the order of the show, the user's
  language, short bubbles, reacting to the actual stage, coins and lives, and one concrete tip
  per stage after a game over.

## Amendment: one core, two hosts, a room per game (2026-12-02)

- **The server core is host-independent.** `src/server/app.ts` holds the tools and their wording
  and takes its surroundings as a `Deps` value. `main.ts` (stdio) and
  `packages/emojio-worker` (Cloudflare Worker, Streamable HTTP, no sign-in) both build from it.
- **Rooms replace the two global channels.** `play-emojio` issues a random game id; every other
  tool takes it and acts only on that game's room (`ports.ts`). A shared public server needs
  this so that players do not hear each other. This supersedes `events.ts` described above.
- **Two room adapters.** On disk (`file-rooms.ts`, polling, for a host that runs two copies of
  the stdio server), and in memory inside one Durable Object per game (`memory-room.ts`, no
  polling, since every request for a game reaches the same object).
- **No tasks over HTTP.** The Worker is stateless, built per request with the SDK's
  `createMcpHandler`; the wait is always a plain call there, which is also all Claude Desktop
  uses.
- **Rooms are not persisted.** An idle room may be restarted by the platform and forget its
  latest post. Accepted for a demo.

## Amendment: descriptions describe, results coach (2026-12-02)

Anthropic's connector directory requires that a tool description say what the tool does and not
tell the model how to behave, and that every tool carry a title and a read-only or destructive
hint. The hosting guidance and the "call this next" instructions therefore moved out of the
three model-facing descriptions and now live only in tool results, where the tool is reporting
what happened. All five tools are annotated. A test enforces both. Whether the model hosts as
well without the guidance in the descriptions has to be re-checked in a real host.

## Dependency added

| Dependency                              | Reason                                                                   | Assessment                                  | Monitoring                       | Exit                                      |
| --------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------- | -------------------------------- | ----------------------------------------- |
| `@modelcontextprotocol/ext-tasks` (dev) | A real task-aware client, so the end-to-end test does not mock the peer. | Official package; version 0.2.3; test-only. | `pnpm audit` in `scripts/ci.sh`. | Used only in `src/server/server.test.ts`. |
