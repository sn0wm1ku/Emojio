// Rooms kept as files on disk, for the local stdio server.
//
// A host may run more than one copy of that server: Claude Desktop starts one for the model's
// tool calls and another for the game view. Memory is not shared between them, so each room
// is a small directory, and each direction in it is two files:
//   <name>.json         the latest post, replaced atomically
//   <name>-taken.txt    the id of the last post a wait received (its receipt)
// Posts are not queued: a direction holds only its latest one.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { none, some, type Option } from "../fp.ts";
import {
  gameEventSchema,
  messageSchema,
  type Posted,
  type Room,
  type Rooms,
  type Wait,
} from "./ports.ts";

const POLL_MS = 200;
// A wait that is already listening takes a post within one poll; this is the least a post
// waits for its receipt.
const RECEIPT_MS = 1000;

type Channel<T> = {
  readonly post: (value: T, graceMs: number) => Promise<boolean>;
  // Waits for a post other than the one identified by `seen`.
  readonly wait: (timeoutMs: number, seen: string) => Wait<T>;
  readonly clear: () => Promise<void>;
};

// Read on every call so that tests can point each server at its own directory.
const stateDir = (): string => process.env["EMOJIO_STATE_DIR"] ?? join(tmpdir(), "emojio");

const channel = <T>(dir: () => string, name: string, schema: z.ZodType<T>): Channel<T> => {
  const file = (): string => join(dir(), `${name}.json`);
  const receipt = (): string => join(dir(), `${name}-taken.txt`);
  const postedSchema = z.object({ id: z.string(), value: schema });

  // The file is a trust boundary: anything unreadable or malformed counts as "no post".
  const read = (): Promise<Option<Posted<T>>> =>
    readFile(file(), "utf8")
      .then((content) => postedSchema.safeParse(JSON.parse(content)))
      .then(
        (parsed) => (parsed.success ? some(parsed.data) : none),
        () => none,
      );

  const poll = async (
    seen: string,
    deadline: number,
    signal: AbortSignal,
  ): Promise<Option<Posted<T>>> => {
    if (signal.aborted) return none;
    const posted = await read();
    if (posted.some && posted.value.id !== seen) {
      await writeFile(receipt(), posted.value.id).catch(() => undefined);
      return posted;
    }
    if (Date.now() >= deadline) return none;
    await sleep(POLL_MS);
    return poll(seen, deadline, signal);
  };

  const received = async (id: string, deadline: number): Promise<boolean> => {
    const taken = await readFile(receipt(), "utf8").catch(() => "");
    if (taken === id) return true;
    if (Date.now() >= deadline) return false;
    await sleep(POLL_MS);
    return received(id, deadline);
  };

  return {
    wait: (timeoutMs, seen) => {
      const controller = new AbortController();
      const run = async (): Promise<Option<Posted<T>>> => {
        await mkdir(dir(), { recursive: true });
        return poll(seen, Date.now() + timeoutMs, controller.signal);
      };
      return { promise: run().catch(() => none), cancel: () => controller.abort() };
    },

    post: (value, graceMs) => {
      const run = async (): Promise<boolean> => {
        await mkdir(dir(), { recursive: true });
        const id = randomUUID();
        const draft = join(dir(), `${name}-${id}.tmp`);
        await writeFile(draft, JSON.stringify({ id, value }));
        await rename(draft, file());
        return received(id, Date.now() + Math.max(graceMs, RECEIPT_MS));
      };
      return run().catch(() => false);
    },

    clear: () => rm(file(), { force: true }).catch(() => undefined),
  };
};

// The model's place in each game, in this process: the id of the last event it was given, and
// how many of its waits in a row came back empty.
type Progress = { readonly cursor: string; readonly empty: number };
const progress = new Map<string, Progress>();
const progressOf = (game: string): Progress => progress.get(game) ?? { cursor: "", empty: 0 };

export const fileRooms: Rooms = (game): Room => {
  const dir = (): string => join(stateDir(), game);
  const events = channel(dir, "event", gameEventSchema);
  const messages = channel(dir, "message", messageSchema);

  return {
    start: async () => {
      await Promise.all([events.clear(), messages.clear()]);
      progress.set(game, { cursor: "", empty: 0 });
    },

    say: (message, graceMs) => messages.post(message, graceMs),
    nextMessage: (seen, timeoutMs) => messages.wait(timeoutMs, seen),

    report: (event, graceMs) => events.post(event, graceMs),
    nextEvent: (timeoutMs) => {
      const wait = events.wait(timeoutMs, progressOf(game).cursor);
      return {
        cancel: wait.cancel,
        promise: wait.promise.then((posted) => {
          if (posted.some) progress.set(game, { ...progressOf(game), cursor: posted.value.id });
          return posted;
        }),
      };
    },

    countEmptyWaits: (hadEvent) => {
      const empty = hadEvent ? 0 : progressOf(game).empty + 1;
      progress.set(game, { ...progressOf(game), empty });
      return Promise.resolve(empty);
    },
  };
};
