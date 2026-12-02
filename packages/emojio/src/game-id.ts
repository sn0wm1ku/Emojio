// How a game's id travels from play-emojio's result to the game view. The server writes the
// line and the view reads it, so both sides share this one definition. No dependencies.
import { none, some, type Option } from "./fp.ts";

export const GAME_ID_LABEL = "GAME ID:";

const LINE = new RegExp(
  `${GAME_ID_LABEL} ([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})`,
);

export const gameIdIn = (text: string): Option<string> => {
  const id = LINE.exec(text)?.[1];
  return id === undefined ? none : some(id);
};
