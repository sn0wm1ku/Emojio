// The fallback line for a game event. Normally the view reports the event to the server and
// a waiting model hears it as a tool result. When nothing is waiting, the view drafts this
// line in the user's message box instead. It is the user's own message once sent, so it is
// short and nearly wordless: symbols and numbers read the same in any language.
import type { GameEvent } from "../game/game.ts";
import { STAGES } from "../game/levels.ts";

export const chatLine = (event: GameEvent): string =>
  [
    "🎮 Emojio",
    event.kind === "game_over" ? "GAME OVER" : "ALL CLEAR",
    `🏁 ${event.stage}/${STAGES.length}`,
    `🪙 ${event.total}`,
    `❤️ ${event.lives}`,
  ].join(" · ");
