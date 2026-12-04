// Cloudflare Worker entry point: Emojio's MCP server over HTTP, with no sign-in.
// A thin shell around the server core in the emojio package. Each request builds a server,
// answers, and is forgotten; what lasts between requests is the game's room, a Durable Object
// that the model's calls and the game view's calls both reach.
import { DurableObject, env, waitUntil } from "cloudflare:workers";
import { createMcpHandler } from "@modelcontextprotocol/server";
import html from "../../../outputs/emojio/mcp-app.html?raw";
import { none, type Option } from "../../emojio/src/fp.ts";
import type { GameEvent } from "../../emojio/src/game/game.ts";
import { buildServer, DEFAULT_TIMING } from "../../emojio/src/server/app.ts";
import { memoryRoom } from "../../emojio/src/server/memory-room.ts";
import type { Message, Posted, Rooms, Wait } from "../../emojio/src/server/ports.ts";
import { PAGE_HEADERS, privacyPage } from "../../emojio/src/server/site.ts";

// One game's room. Cloudflare requires a class here; it only forwards to the room functions.
// Every request for one game id reaches the same instance, one at a time.
export class GameRoom extends DurableObject {
  readonly #room = memoryRoom();

  start(): void {
    this.#room.start();
  }
  say(message: Message, graceMs: number): Promise<boolean> {
    return this.#room.say(message, graceMs);
  }
  nextMessage(waitId: string, seen: string, timeoutMs: number): Promise<Option<Posted<Message>>> {
    return this.#room.nextMessage(waitId, seen, timeoutMs);
  }
  report(event: GameEvent, graceMs: number): Promise<boolean> {
    return this.#room.report(event, graceMs);
  }
  nextEvent(waitId: string, timeoutMs: number): Promise<Option<Posted<GameEvent>>> {
    return this.#room.nextEvent(waitId, timeoutMs);
  }
  cancel(waitId: string): void {
    this.#room.cancel(waitId);
  }
  countEmptyWaits(hadEvent: boolean): number {
    return this.#room.countEmptyWaits(hadEvent);
  }
}

// A remote wait: it is named, so that giving up on it here also ends it in the room.
const waitOn = <T>(
  begin: (waitId: string) => Promise<Option<Posted<T>>>,
  cancel: (waitId: string) => Promise<void>,
): Wait<T> => {
  const waitId = crypto.randomUUID();
  return {
    promise: begin(waitId).catch(() => none),
    // Kept alive past the response: a cancel sent just before answering must still reach the room.
    cancel: () => waitUntil(cancel(waitId).catch(() => undefined)),
  };
};

// The room port, backed by the Durable Object named after the game id. A failed call to the
// room is an expected failure (the platform restarted it): it reads as "nobody there".
const rooms: Rooms = (game) => {
  // The config names this Worker by string, so the generated types cannot see the class.
  const room = (env.ROOMS as unknown as DurableObjectNamespace<GameRoom>).getByName(game);
  const cancel = (waitId: string): Promise<void> => Promise.resolve(room.cancel(waitId));
  return {
    start: () => Promise.resolve(room.start()).catch(() => undefined),
    say: (message, graceMs) => Promise.resolve(room.say(message, graceMs)).catch(() => false),
    nextMessage: (seen, timeoutMs) =>
      waitOn((waitId) => Promise.resolve(room.nextMessage(waitId, seen, timeoutMs)), cancel),
    report: (event, graceMs) => Promise.resolve(room.report(event, graceMs)).catch(() => false),
    nextEvent: (timeoutMs) =>
      waitOn((waitId) => Promise.resolve(room.nextEvent(waitId, timeoutMs)), cancel),
    countEmptyWaits: (hadEvent) =>
      Promise.resolve(room.countEmptyWaits(hadEvent)).catch(() => (hadEvent ? 0 : 1)),
  };
};

// Workers Logs keeps each line; one JSON object per line makes them searchable.
const log = (event: string, detail: Readonly<Record<string, unknown>>): void =>
  console.log(JSON.stringify({ event, ...detail }));

const mcp = createMcpHandler(() =>
  buildServer({
    ...DEFAULT_TIMING,
    rooms,
    viewHtml: html,
    newGameId: () => crypto.randomUUID(),
    log,
    // A stateless server keeps nothing between requests, so it cannot run the wait as a task.
    tasks: none,
  }),
);

export default {
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/mcp") return mcp.fetch(request);
    // The home page and its files are static assets, served before this handler runs. What
    // reaches here is the privacy policy, or an address that does not exist.
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed\n", { status: 405, headers: { allow: "GET, HEAD" } });
    }
    if (pathname === "/privacy") return new Response(privacyPage(), { headers: PAGE_HEADERS });
    return new Response("Not found\n", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
