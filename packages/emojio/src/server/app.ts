// The server core: Emojio's tools and their wording, with no knowledge of how it is hosted.
// The local stdio entry point and the Cloudflare Worker both build their server from here,
// each supplying its own rooms (where the model and the game meet) through `Deps`.
// Nothing in this file touches Node or Cloudflare APIs. No game rules live here.
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import {
  McpServer,
  type CallToolResult,
  type RegisteredTool,
  type RequestId,
  type Server,
  type ServerCapabilities,
  type Task,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Option } from "../fp.ts";
import { GAME_ID_LABEL } from "../game-id.ts";
import { LIVES, type GameEvent } from "../game/game.ts";
import { STAGES } from "../game/levels.ts";
import {
  gameEventSchema,
  gameIdSchema,
  MAX_SPEECH,
  speechSchema,
  type Posted,
  type Rooms,
} from "./ports.ts";

export const VIEW_URI = "ui://emojio/mcp-app.html";

// Optional support for running the wait as an MCP task. The stdio server provides it; a
// stateless host does not.
export type TaskSupport = {
  readonly capabilities: NonNullable<ServerCapabilities["tasks"]>;
  readonly ttlMs: number;
  readonly registerHandlers: (server: Server) => void;
  readonly allow: (tool: RegisteredTool) => void;
  readonly askedForTask: (id: RequestId) => boolean;
  readonly start: (
    server: Server,
    work: { readonly result: Promise<CallToolResult>; readonly cancel: () => void },
  ) => Task;
};

export type Deps = {
  readonly rooms: Rooms;
  readonly viewHtml: string;
  readonly newGameId: () => string;
  readonly log: (event: string, detail: Readonly<Record<string, unknown>>) => void;
  readonly tasks: Option<TaskSupport>;
  // How long each side's wait lasts. Without a task, the model's wait is an ordinary tool
  // call, so it must end before the caller's request timeout (60 s by default in the MCP
  // SDKs). The view's long-poll is tighter: Claude allows a view's tool call 45 seconds.
  readonly modelWaitMs: number;
  readonly viewWaitMs: number;
  // Both sides re-call their wait, leaving a short gap each time. A post that lands in a gap
  // holds on this long for the other side to come back before reporting nobody is there.
  readonly modelGraceMs: number;
  readonly viewGraceMs: number;
};

export const DEFAULT_TIMING = {
  modelWaitMs: 50 * 1000,
  viewWaitMs: 30 * 1000,
  modelGraceMs: 15 * 1000,
  // Long enough for a game window that is still loading: words nobody receives end the hosting.
  viewGraceMs: 10 * 1000,
};

// A plain (non-task) wait is re-called by the model while the user plays. This bounds it:
// 12 waits of 50 seconds is 10 minutes.
const MAX_EMPTY_WAITS = 12;

const stageList = STAGES.map((stage, index) => `${index + 1} = ${stage.name}`).join(", ");

const text = (...paragraphs: readonly string[]): CallToolResult => ({
  content: [{ type: "text", text: paragraphs.join("\n\n") }],
});

// A tool's title, in both places it is read: MCP clients read the top-level one, and the
// connector directory reads the one in the annotations.
const titled = (title: string, hints: Readonly<Record<string, boolean>>) => ({
  title,
  annotations: { title, ...hints },
});

const SAY_HINT =
  `Pass it as the "say" argument: plain text, at most ${MAX_SPEECH} characters, in the ` +
  "language the user has been using. The game shows it to the player in a speech bubble.";

const GAME_HINT =
  'Pass the game id from play-emojio as the "game" argument, exactly as it was given.';

// How to host the game well. Emojio is a showcase of a game and a model reacting to each
// other, so the model's manner is part of the product.
const HOSTING =
  "You are the game's live host, and the bubble is your only voice while the user plays. " +
  "Speak in the language the user has been using. Be warm and playful, like a friend " +
  "watching over their shoulder at an arcade. Keep each bubble to two to four short lines " +
  "so it is read at a glance. React to what actually happened (the stage's name, their " +
  "coins, their lives) instead of generic praise, and do not repeat a line you already used.";

// One concrete tip per stage for the model to pass on after a game over.
const TIPS: readonly string[] = [
  "hold Space longer to clear the pit, and land on the snail to squash it",
  "stay small and walk under the ghost without jumping, and hop the lava one platform at a time",
];

// What the model is told when its words reached no game window: the window has not loaded, or
// the client cannot run the speech bubble (reported from a mobile client, 2026-12).
const NOT_SHOWN = text(
  "NOT SHOWN. No game window received your words, so the user has not seen them. The game " +
    "may not have loaded yet, or this app may not support the speech bubble.",
  "Write the same words in the chat now, in the user's language, and end your turn. Do not " +
    "call await-emojio-event again for this game. If the user tells you how a game went, " +
    "answer in the chat.",
);

// What the model is told when a wait ends. Each ending says what happened and what to do next.
// `mayRetry` is false for a task, which already waited its whole time-to-live.
const describe = (
  event: Option<Posted<GameEvent>>,
  empty: number,
  mayRetry: boolean,
): CallToolResult => {
  if (!event.some) {
    return mayRetry && empty < MAX_EMPTY_WAITS
      ? text(
          `NO EVENT YET (wait ${empty} of ${MAX_EMPTY_WAITS}). The user is probably still ` +
            "playing.",
          'Call await-emojio-event again right now, with the same "game" and no "say" ' +
            "argument, to keep listening. Do not write anything to the user first.",
        )
      : text(
          "NO EVENT. The game reported no outcome in the time allowed; the user may have " +
            "stopped playing.",
          "Stop waiting: do not call await-emojio-event again unless the user says they are " +
            "playing. Say nothing about this unless the user asks.",
        );
  }
  const { kind, stage, total, lives } = event.value.value;
  const where = `stage ${stage} of ${STAGES.length} (${STAGES[stage - 1]?.name ?? "unknown"})`;
  return kind === "game_over"
    ? text(
        `GAME OVER. The user ran out of lives on ${where}, with ${total} coins banked from ` +
          "earlier stages.",
        "Call await-emojio-event again right now, with the same game id, and say something " +
          "to keep them going: sympathise in a few words, give this one tip in your own words " +
          `(${TIPS[stage - 1] ?? "take the jumps one at a time"}), and tell them the ↻ button ` +
          `restarts the stage. ${SAY_HINT}`,
        "Do not write it in the chat: chat text is not shown to the user while you are still " +
          "waiting.",
      )
    : text(
        `ALL CLEAR. The user cleared all ${STAGES.length} stages, banked ${total} coins, and ` +
          `finished with ${lives} of ${LIVES} lives.`,
        "The game is finished, but its window stays open until you close it. Call " +
          "end-emojio now, with the same game id, and say your congratulations: name the " +
          "coins they banked and the lives they kept. Make it a real send-off: that line is " +
          `the one thing left on screen where the game was. ${SAY_HINT} Do not call ` +
          "await-emojio-event again.",
      );
};

export const buildServer = (deps: Deps): McpServer => {
  const { rooms, log, tasks } = deps;
  const server = new McpServer(
    { name: "emojio", version: "0.1.0" },
    tasks.some ? { capabilities: { tasks: tasks.value.capabilities } } : {},
  );
  if (tasks.some) tasks.value.registerHandlers(server.server);

  registerAppTool(
    server,
    "play-emojio",
    {
      ...titled("Play Emojio", {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      }),
      description:
        "Open Emojio, a small side-scrolling platform game drawn entirely with emoji, for the " +
        "user to play with the keyboard or touch. Optionally choose the starting stage " +
        `(${stageList}). Returns as soon as the game is on screen, with a game id, the ` +
        "controls and the rules; it does not wait for the game to end. The game screen shows " +
        "no words of its own: text passed to await-emojio-event appears in a speech bubble " +
        "inside the game, game events are returned by that tool, and end-emojio closes the " +
        "game window.",
      // Strict: unknown fields are rejected rather than silently ignored.
      inputSchema: z.strictObject({
        stage: z
          .number()
          .int()
          .min(1)
          .max(STAGES.length)
          .optional()
          .describe(`Stage to start on: ${stageList}. Defaults to 1.`),
      }),
      _meta: { ui: { resourceUri: VIEW_URI } },
    },
    async ({ stage }) => {
      const chosen = stage ?? 1;
      const game = deps.newGameId();
      await rooms(game).start();
      log("tool_call", { tool: "play-emojio", stage: chosen, game });
      return text(
        `${GAME_ID_LABEL} ${game}`,
        `Emojio is open on stage ${chosen} of ${STAGES.length} ` +
          `(${STAGES[chosen - 1]?.name ?? "unknown"}) and waiting for the user to start. ` +
          "The game has not been played yet.",
        "NEXT STEP, in this same turn: call await-emojio-event with that game id and say a " +
          "welcome: one inviting line, then the controls, then the rules, from the facts " +
          `below, in your own words. ${SAY_HINT} Line breaks are fine. Do not write it in ` +
          "the chat instead: chat text is not shown to the user while you are waiting, so " +
          "the bubble is the only place they will see it.",
        HOSTING,
        "Controls: press the round ▶ button or Enter to start. Move with the arrow keys " +
          "or A and D. Jump with Space (W, Z or Up also work); hold it to jump higher. " +
          "On a touch screen, use the ◀ ▶ ▲ buttons under the game.",
        "Rules: run right and reach the 🏁 flag. Land on critters to squash them. Bump " +
          "🎁 boxes from below for a coin or a 🧸 teddy; a teddy makes you big, and being " +
          "big saves you from one hit. Anything burning or glowing red hurts, and so " +
          "does falling into a pit. There are 3 lives; losing one resets the stage's coins.",
        "await-emojio-event then waits for the game and returns GAME OVER or ALL CLEAR, and " +
          "tells you what to do next.",
      );
    },
  );

  // The long-running tool. Asked to run as a task, it returns a task handle at once and the
  // outcome arrives as the task's result; otherwise it simply blocks for a short while.
  const awaitEvent = server.registerTool(
    "await-emojio-event",
    {
      ...titled("Speak to the Emojio player, then wait for a game event", {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      }),
      description:
        'Shows text to the Emojio player, then waits for the next game event. If "say" is ' +
        "given, the text appears in a speech bubble inside the game that play-emojio opened. " +
        "The call then waits for that game to report an outcome and returns it: GAME OVER " +
        "(out of lives) or ALL CLEAR (every stage cleared). It is long-running: it can run as " +
        "a task where the client supports tasks. Without a task it returns NO EVENT YET after " +
        `${deps.modelWaitMs / 1000} seconds if nothing has happened, and can be called again ` +
        "to keep waiting.",
      inputSchema: z.strictObject({
        game: gameIdSchema.describe(GAME_HINT),
        say: speechSchema
          .optional()
          .describe(
            "What to tell the player now, in their language: plain text, at most " +
              `${MAX_SPEECH} characters. Shown in a speech bubble in the game. Omit it to ` +
              "keep listening without changing the bubble.",
          ),
      }),
    },
    async ({ game, say }, ctx) => {
      const room = rooms(game);
      const asTask = tasks.some && tasks.value.askedForTask(ctx.mcpReq.id);
      // Listening starts first: waiting for the bubble's receipt must not leave a gap in which
      // a game event could go unheard.
      const wait = room.nextEvent(asTask ? tasks.value.ttlMs : deps.modelWaitMs);
      const shown =
        say === undefined
          ? "nothing said"
          : await room.say({ say, close: false }, deps.viewGraceMs);
      log("tool_call", {
        tool: "await-emojio-event",
        game,
        asTask,
        said: say?.length ?? 0,
        bubbleShown: shown,
      });
      if (shown === false) {
        // Waiting on would leave the user with nothing on screen and the model silent. The event
        // wait is cancelled so a later report comes back undelivered and the view drafts it in chat.
        wait.cancel();
        return NOT_SHOWN;
      }
      const result = wait.promise.then(async (event) =>
        describe(event, await room.countEmptyWaits(event.some), !asTask),
      );
      if (!asTask) {
        ctx.mcpReq.signal.addEventListener("abort", wait.cancel, { once: true });
        return result;
      }
      const task = tasks.value.start(server.server, { result, cancel: wait.cancel });
      return {
        ...text(`Waiting for the game in the background (task ${task.taskId}).`),
        task,
      };
    },
  );
  if (tasks.some) tasks.value.allow(awaitEvent);

  // The model's last word to the game: it closes the game window. The view does not close on
  // its own; it waits to be told.
  server.registerTool(
    "end-emojio",
    {
      ...titled("Close the Emojio game", {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      }),
      description:
        "Closes the Emojio game window that play-emojio opened. The game stops and its window " +
        'shrinks to one line showing the optional "say" text. For use when the game is ' +
        "finished (await-emojio-event returned ALL CLEAR) or the user has finished playing. A " +
        "closed game cannot be reopened; play-emojio starts a new one.",
      inputSchema: z.strictObject({
        game: gameIdSchema.describe(GAME_HINT),
        say: speechSchema
          .optional()
          .describe(
            "Your last line to the player, in their language: plain text, at most " +
              `${MAX_SPEECH} characters. It stays on screen where the game was.`,
          ),
      }),
    },
    async ({ game, say }) => {
      const heard = await rooms(game).say({ say, close: true }, deps.viewGraceMs);
      log("tool_call", { tool: "end-emojio", game, said: say?.length ?? 0, viewListening: heard });
      return heard
        ? text(
            "The game window is closing and shows your last line.",
            "End your turn now with one short line in the chat, in the user's language.",
          )
        : text(
            "NOT CONFIRMED. The close instruction was sent, but no game window was listening " +
              "for it; the window may already be closed, or may close within half a minute.",
            "Do not call end-emojio again. End your turn now with one short line in the chat, " +
              "in the user's language.",
          );
    },
  );

  // Called by the game view, not by the model: it reports that the game ended.
  registerAppTool(
    server,
    "report-emojio-event",
    {
      ...titled("Report an Emojio game event", {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      }),
      description:
        "Used by the Emojio game view to report that the game ended. Not for the model to call.",
      inputSchema: z.strictObject({ game: gameIdSchema, event: gameEventSchema }),
      _meta: { ui: { resourceUri: VIEW_URI, visibility: ["app"] } },
    },
    async ({ game, event }) => {
      const delivered = await rooms(game).report(event, deps.modelGraceMs);
      log("game_event", { game, ...event, delivered });
      // The view reads this word: "undelivered" tells it to fall back to a chat message.
      return text(delivered ? "delivered" : "undelivered");
    },
  );

  // Called by the game view, not by the model: a long-poll for the model's next words. The
  // view passes the id of the words it already shows, and calls again as soon as this returns.
  registerAppTool(
    server,
    "next-emojio-speech",
    {
      ...titled("Wait for the model's next words", { readOnlyHint: true, openWorldHint: false }),
      description:
        "Used by the Emojio game view to receive what the model says. Not for the model to call.",
      inputSchema: z.strictObject({ game: gameIdSchema, seen: z.string().max(100) }),
      _meta: { ui: { resourceUri: VIEW_URI, visibility: ["app"] } },
    },
    async ({ game, seen }, ctx) => {
      const wait = rooms(game).nextMessage(seen, deps.viewWaitMs);
      ctx.mcpReq.signal.addEventListener("abort", wait.cancel, { once: true });
      const next = await wait.promise;
      // The view parses this JSON: the new words with their id, or nothing new yet.
      return text(JSON.stringify(next.some ? { id: next.value.id, ...next.value.value } : {}));
    },
  );

  registerAppResource(
    server,
    "Emojio game",
    VIEW_URI,
    { description: "The Emojio game page: a single self-contained HTML file." },
    () => ({ contents: [{ uri: VIEW_URI, mimeType: RESOURCE_MIME_TYPE, text: deps.viewHtml }] }),
  );

  return server;
};
