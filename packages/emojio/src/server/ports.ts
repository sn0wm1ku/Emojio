// What the server core needs from the outside world, as plain functions. Two adapters
// implement it: files on disk for the local stdio server, a Durable Object on Cloudflare.
// Nothing in this file touches Node or Cloudflare APIs.
import { z } from "zod";
import type { Option } from "../fp.ts";
import { LIVES, type GameEvent } from "../game/game.ts";
import { STAGES } from "../game/levels.ts";

// The one definition of a valid game event, used wherever one crosses a boundary.
export const gameEventSchema = z.strictObject({
  kind: z.enum(["game_over", "all_clear"]),
  stage: z.number().int().min(1).max(STAGES.length),
  total: z.number().int().min(0).max(9999),
  lives: z.number().int().min(0).max(LIVES),
});

// What the model says to the player. Plain text only; the view shows it as text, never HTML.
export const MAX_SPEECH = 600;
export const speechSchema = z.string().trim().min(1).max(MAX_SPEECH);

// A message from the model to the game view: words for the bubble, and whether the game
// should now close.
export const messageSchema = z.strictObject({ say: speechSchema.optional(), close: z.boolean() });
export type Message = z.infer<typeof messageSchema>;

// Every game has its own room, named by an id that play-emojio issues. On a shared server
// this is what keeps one player's game from hearing another's.
export const gameIdSchema = z.uuid();

export type Posted<T> = { readonly id: string; readonly value: T };

// A wait that can be abandoned. The promise resolves with the post, or with nothing on
// timeout or cancel; it never rejects.
export type Wait<T> = {
  readonly promise: Promise<Option<Posted<T>>>;
  readonly cancel: () => void;
};

// One game's meeting point between the model and the game view. Both sides wait by
// re-calling, which leaves short gaps; the grace periods cover them. No method rejects.
export type Room = {
  // Forgets everything from an earlier game in this room.
  readonly start: () => Promise<void>;

  // Model to view. Resolves to whether the view received it, at once or within `graceMs`.
  readonly say: (message: Message, graceMs: number) => Promise<boolean>;
  // The view's long-poll: the next message other than the one identified by `seen`.
  readonly nextMessage: (seen: string, timeoutMs: number) => Wait<Message>;

  // View to model. Resolves to whether the model received it, at once or within `graceMs`.
  readonly report: (event: GameEvent, graceMs: number) => Promise<boolean>;
  // The model's wait. It resumes after the last event the model was given, so an event that
  // arrives between two waits is returned by the next one.
  readonly nextEvent: (timeoutMs: number) => Wait<GameEvent>;

  // Counts waits in a row that ended with no event; an event resets it. This bounds how long
  // a model keeps re-calling a wait that is an ordinary tool call.
  readonly countEmptyWaits: (hadEvent: boolean) => Promise<number>;
};

export type Rooms = (game: string) => Room;
