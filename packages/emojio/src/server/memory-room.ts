// One game's room held in memory. On Cloudflare each game has its own Durable Object, which
// is a single thread that every request for that game reaches, so the model's wait and the
// view's report meet here directly, with no polling.
// Nothing in this file touches Node or Cloudflare APIs.
//
// shortcut: nothing is persisted, so a room forgets its latest post if the platform restarts
// it; a wait or long-poll in flight keeps it alive, so this only happens to an idle game.
// Persist `latest` and `cursor` if games ever need to survive a restart.
import { none, some, type Option } from "../fp.ts";
import type { GameEvent } from "../game/game.ts";
import type { Message, Posted } from "./ports.ts";

type Slot<T> = {
  latest: Option<Posted<T>>;
  // The id of the last post a wait received.
  taken: string;
  readonly waiters: Map<string, (posted: Option<Posted<T>>) => void>;
  readonly posters: Set<() => void>;
};

const slot = <T>(): Slot<T> => ({
  latest: none,
  taken: "",
  waiters: new Map(),
  posters: new Set(),
});

const take = <T>(s: Slot<T>, posted: Posted<T>): void => {
  s.taken = posted.id;
  s.posters.forEach((wake) => wake());
  s.posters.clear();
};

// Resolves to whether a wait received the post, at once or within `graceMs`.
const post = <T>(s: Slot<T>, value: T, graceMs: number): Promise<boolean> => {
  const posted = { id: crypto.randomUUID(), value };
  s.latest = some(posted);
  if (s.waiters.size > 0) {
    const waiting = [...s.waiters.values()];
    s.waiters.clear();
    take(s, posted);
    waiting.forEach((resolve) => resolve(some(posted)));
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const wake = (): void => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      s.posters.delete(wake);
      resolve(s.taken === posted.id);
    }, graceMs);
    s.posters.add(wake);
  });
};

// Waits for a post other than the one identified by `seen`.
const wait = <T>(
  s: Slot<T>,
  waitId: string,
  seen: string,
  timeoutMs: number,
): Promise<Option<Posted<T>>> => {
  if (s.latest.some && s.latest.value.id !== seen) {
    take(s, s.latest.value);
    return Promise.resolve(s.latest);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      s.waiters.delete(waitId);
      resolve(none);
    }, timeoutMs);
    s.waiters.set(waitId, (posted) => {
      clearTimeout(timer);
      resolve(posted);
    });
  });
};

const cancel = <T>(s: Slot<T>, waitId: string): void => {
  const resolve = s.waiters.get(waitId);
  s.waiters.delete(waitId);
  resolve?.(none);
};

// The same operations as the `Room` port, except that a wait is named by an id so that it can
// be cancelled from the other side of a remote call.
export type MemoryRoom = {
  readonly start: () => void;
  readonly say: (message: Message, graceMs: number) => Promise<boolean>;
  readonly nextMessage: (
    waitId: string,
    seen: string,
    timeoutMs: number,
  ) => Promise<Option<Posted<Message>>>;
  readonly report: (event: GameEvent, graceMs: number) => Promise<boolean>;
  readonly nextEvent: (waitId: string, timeoutMs: number) => Promise<Option<Posted<GameEvent>>>;
  readonly cancel: (waitId: string) => void;
  readonly countEmptyWaits: (hadEvent: boolean) => number;
};

export const memoryRoom = (): MemoryRoom => {
  const messages = slot<Message>();
  const events = slot<GameEvent>();
  // The model's place: the last event it was given, and its empty waits in a row.
  const model = { cursor: "", empty: 0 };

  return {
    start: () => {
      messages.latest = none;
      events.latest = none;
      model.cursor = "";
      model.empty = 0;
    },
    say: (message, graceMs) => post(messages, message, graceMs),
    nextMessage: (waitId, seen, timeoutMs) => wait(messages, waitId, seen, timeoutMs),
    report: (event, graceMs) => post(events, event, graceMs),
    nextEvent: (waitId, timeoutMs) =>
      wait(events, waitId, model.cursor, timeoutMs).then((posted) => {
        if (posted.some) model.cursor = posted.value.id;
        return posted;
      }),
    cancel: (waitId) => {
      cancel(messages, waitId);
      cancel(events, waitId);
    },
    countEmptyWaits: (hadEvent) => {
      model.empty = hadEvent ? 0 : model.empty + 1;
      return model.empty;
    },
  };
};
