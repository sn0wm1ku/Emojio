// Canvas adapter: draws one game state. Every graphic is an emoji drawn as text, at a size
// that suits what it is: small coins, big clouds and trees, a tall flag.
import {
  cameraX,
  heightOf,
  tileAt,
  GROW_TIME,
  ITEM_SIZE,
  PLAYER_W,
  VIEW_COLS,
  type State,
} from "../game/game.ts";
import { STAGES, type Theme } from "../game/levels.ts";

export const TILE = 32;
export const WIDTH = VIEW_COLS * TILE;
export const HEIGHT = 12 * TILE;

const FONT = `${TILE}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
const DANGER_GLOW = "#ff2d2d";
const BLINK_MS = 500;
// Emoji whose artwork faces right; the rest face left or are symmetric. Checked on Apple's
// emoji font; another platform's artwork may differ.
const DRAWN_FACING_RIGHT = ["🐌"];

type Sprite = { readonly glyph: string; readonly scale: number; readonly danger: boolean };

const sprite = (glyph: string, scale = 1, danger = false): Sprite => ({ glyph, scale, danger });

const spriteAt = (theme: Theme, tiles: State["tiles"], tx: number, ty: number): Sprite => {
  const ch = tileAt(tiles, tx, ty);
  return ch === "#"
    ? sprite(tileAt(tiles, tx, ty - 1) === "#" ? theme.fill : theme.top)
    : ch === "^"
      ? sprite(theme.hazard, 1.1, true)
      : ch === "c"
        ? sprite(theme.c, 1.7)
        : ch === "t"
          ? sprite(theme.t, 1.5)
          : ch === "o"
            ? sprite("🪙", 0.6)
            : ch === "F"
              ? sprite("🏁", 1.6)
              : ch === "B"
                ? sprite("🧱")
                : ch === "G" || ch === "M"
                  ? sprite("🎁")
                  : ch === "U"
                    ? sprite("📤") // an open tray whose contents have popped out
                    : sprite("");
};

const playerGlyph = (s: State): string =>
  s.phase === "dead" || s.phase === "over"
    ? "🧎‍♀️"
    : s.phase === "clear" || s.phase === "won"
      ? "💃"
      : !s.player.onGround && s.phase !== "title"
        ? "🤸‍♀️"
        : Math.abs(s.player.vx) > 1
          ? "🏃‍♀️"
          : "🧍‍♀️";

// `now` is the frame time in milliseconds; it only drives the hazard blink. Pass 0 for a
// still picture (reduced motion).
export const draw = (ctx: CanvasRenderingContext2D, s: State, now: number): void => {
  const stage = STAGES[s.stage];
  if (!stage) throw new Error(`there is no stage ${s.stage}`);
  const { theme } = stage;
  const cam = cameraX(s);
  // One change every half second: well under the three-flashes-a-second safety limit.
  const lit = Math.floor(now / BLINK_MS) % 2 === 1;

  // Draws a glyph standing on the bottom edge of the tile cell at (tx, ty), so bigger sprites
  // grow upward and sideways but keep their feet on the ground. `flip` mirrors it.
  const put = (glyph: string, tx: number, ty: number, scale = 1, flip = 1): void => {
    ctx.save();
    ctx.translate((tx - cam + 0.5) * TILE, (ty + 1 - scale / 2) * TILE);
    ctx.scale(flip * scale, scale);
    ctx.fillText(glyph, 0, 0);
    ctx.restore();
  };
  // Coins and clouds float, so they stay centred in their cell instead.
  const float = (glyph: string, tx: number, ty: number, scale: number): void =>
    put(glyph, tx, ty - (1 - scale) / 2, scale);

  ctx.fillStyle = theme.sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.font = FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const firstCol = Math.floor(cam) - 1;
  const cols = Array.from({ length: VIEW_COLS + 3 }, (_, i) => firstCol + i);
  s.tiles.forEach((_, ty) =>
    cols.forEach((tx) => {
      const { glyph, scale, danger } = spriteAt(theme, s.tiles, tx, ty);
      if (glyph === "") return;
      const ch = tileAt(s.tiles, tx, ty);
      if (danger) {
        // Hazards glow red and burn: a cactus has a flickering flame over it, a flame flares.
        const burning = glyph !== "🔥";
        ctx.save();
        ctx.shadowColor = DANGER_GLOW;
        ctx.shadowBlur = TILE / 2;
        put(glyph, tx, ty, !burning && lit ? scale * 1.25 : scale);
        ctx.restore();
        // The flame sits on the tip, overlapping only the top of the plant.
        if (burning) put("🔥", tx, ty - 0.8, lit ? 0.7 : 0.5);
      } else if (ch === "o" || ch === "c") {
        float(glyph, tx, ty, scale);
      } else {
        put(glyph, tx, ty, scale);
      }
    }),
  );

  s.items.forEach((i) => put("🧸", i.x + ITEM_SIZE / 2 - 0.5, i.y + ITEM_SIZE - 1, 0.9));
  // An enemy is mirrored whenever it moves against the way its emoji is drawn, so it turns
  // around and never walks backward.
  s.enemies.forEach((e) => {
    const glyph = e.kind === "w" ? theme.walker : theme.flyer;
    put(glyph, e.x, e.y, 1, e.vx > 0 === DRAWN_FACING_RIGHT.includes(glyph) ? 1 : -1);
  });
  s.fx.forEach((f) => float(f.glyph, f.x, f.y - f.age * 2, 0.8));

  // Athlete emoji face left, so the figure is mirrored when the player faces right. A big
  // player is drawn bigger, and blinks while briefly invulnerable after shrinking.
  const blinking = Math.floor(s.player.invulnerable * 10) % 2 === 1;
  ctx.save();
  ctx.globalAlpha = blinking ? 0.35 : 1;
  put(
    playerGlyph(s),
    s.player.x + PLAYER_W / 2 - 0.5,
    s.player.y + heightOf(s.player) - 1,
    athleteScale(s.player.big, now === 0 ? 0 : s.player.growing),
    s.player.facing === 1 ? -1 : 1,
  );
  ctx.restore();
};

const SMALL_SCALE = 1.3;
const BIG_SCALE = 2.2;

// The size to draw the athlete at. Right after a teddy is caught she swells from small to
// big, overshooting and wobbling a few times before settling. `growing` counts down from
// GROW_TIME to 0; pass 0 to skip the animation (reduced motion).
export const athleteScale = (big: boolean, growing: number): number => {
  if (!big) return SMALL_SCALE;
  if (growing <= 0) return BIG_SCALE;
  const progress = 1 - Math.min(growing, GROW_TIME) / GROW_TIME;
  // A damped spring: 0 at the start, past 1 a quarter of the way in, settling on 1.
  const spring = 1 - (1 - progress) ** 2 * Math.cos(progress * Math.PI * 4);
  return SMALL_SCALE + (BIG_SCALE - SMALL_SCALE) * spring;
};
