// Pure game core: step(state, input) returns the next state. No DOM, no mutation.
// Units are tiles and seconds; one step is one fixed 1/60 s tick.
import { fromNullable, none, some, type Option } from "../fp.ts";
import { STAGES } from "./levels.ts";

export const DT = 1 / 60;
export const VIEW_COLS = 20;
export const PLAYER_W = 0.7;
export const PLAYER_H = 0.9;
export const BIG_H = 1.6;
export const ITEM_SIZE = 0.8;
// How long the grow animation plays after catching a teddy, in seconds.
export const GROW_TIME = 0.7;
export const LIVES = 3;

const EPS = 1e-6;
const MOVE = 6.5;
const ACCEL = 14;
const GRAVITY = 40;
const JUMP = 15.5;
const JUMP_CUT = 6;
const MAX_FALL = 20;
const BOUNCE = 11;
const ENEMY_SPEED = 2;
const FLY_RANGE = 2;
const COYOTE = 0.08;
const BUFFER = 0.1;
const ITEM_SPEED = 2.5;
const INVULNERABLE = 1.5;
const SOLID = "#BGMU";

export type Tiles = readonly string[];
export type Phase = "title" | "playing" | "dead" | "clear" | "over" | "won";

export type Input = {
  readonly left: boolean;
  readonly right: boolean;
  readonly jump: boolean;
  readonly jumpPressed: boolean;
  readonly start: boolean;
};

export type Player = {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly onGround: boolean;
  readonly coyote: number;
  readonly buffer: number;
  readonly facing: 1 | -1;
  // A teddy makes the player big: taller, and able to take one hit by shrinking.
  readonly big: boolean;
  readonly invulnerable: number;
  // Counts down from GROW_TIME after a teddy is caught. Only the drawing uses it; the
  // player is already full height for collisions.
  readonly growing: number;
};

// A teddy released from a gift box. It walks, falls, and turns at walls.
export type Item = {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
};

export type Enemy = {
  readonly kind: "w" | "f";
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly homeX: number;
};

export type Fx = {
  readonly glyph: string;
  readonly x: number;
  readonly y: number;
  readonly age: number;
};

export type State = {
  readonly phase: Phase;
  readonly stage: number;
  readonly tiles: Tiles;
  readonly player: Player;
  readonly enemies: readonly Enemy[];
  readonly items: readonly Item[];
  // Two counters. `coins` is the current stage's haul: shown while playing, and lost with a
  // life. `total` is the whole game's: it only grows when a stage is cleared.
  readonly coins: number;
  readonly total: number;
  readonly lives: number;
  readonly timer: number;
  readonly fx: readonly Fx[];
};

type Cell = { readonly tx: number; readonly ty: number };

const isSolid = (ch: string): boolean => SOLID.includes(ch);

// Left and right of the map are walls; above and below are open (falling out kills).
export const widthOf = (tiles: Tiles): number => tiles[0]?.length ?? 0;

export const tileAt = (tiles: Tiles, tx: number, ty: number): string =>
  tx < 0 || tx >= widthOf(tiles) ? "#" : (tiles[ty]?.[tx] ?? " ");

const setTile = (tiles: Tiles, tx: number, ty: number, ch: string): Tiles =>
  tiles.map((row, y) => (y === ty ? row.slice(0, tx) + ch + row.slice(tx + 1) : row));

const range = (from: number, to: number): readonly number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

const cellsIn = (x: number, y: number, w: number, h: number): readonly Cell[] =>
  range(Math.floor(y), Math.floor(y + h - EPS)).flatMap((ty) =>
    range(Math.floor(x), Math.floor(x + w - EPS)).map((tx) => ({ tx, ty })),
  );

const blocked = (tiles: Tiles, x: number, y: number, w: number, h: number): boolean =>
  cellsIn(x, y, w, h).some((c) => isSolid(tileAt(tiles, c.tx, c.ty)));

export const heightOf = (p: Pick<Player, "big">): number => (p.big ? BIG_H : PLAYER_H);

const touchesEnemy = (x: number, y: number, h: number, e: Enemy): boolean =>
  x < e.x + 0.9 && x + PLAYER_W > e.x + 0.1 && y < e.y + 0.85 && y + h > e.y + 0.15;

const touchesItem = (x: number, y: number, h: number, i: Item): boolean =>
  x < i.x + ITEM_SIZE && x + PLAYER_W > i.x && y < i.y + ITEM_SIZE && y + h > i.y;

export const loadStage = (stage: number, total: number, lives: number, big = false): State => {
  const found = fromNullable(STAGES[stage]);
  if (!found.some) throw new Error(`there is no stage ${stage}`);
  const rows = found.value.rows;
  const cells = rows.flatMap((row, y) => [...row].map((ch, x) => ({ ch, x, y })));
  const startCell = fromNullable(cells.find((c) => c.ch === "P"));
  if (!startCell.some) throw new Error(`stage ${stage} has no player start`);
  const start = startCell.value;
  return {
    phase: "playing",
    stage,
    coins: 0,
    total,
    lives,
    timer: 0,
    fx: [],
    tiles: rows.map((row) => row.replace(/[Pwf]/g, " ")),
    player: {
      x: start.x + (1 - PLAYER_W) / 2,
      y: start.y + 1 - heightOf({ big }),
      vx: 0,
      vy: 0,
      onGround: false,
      coyote: 0,
      buffer: 0,
      facing: 1,
      big,
      invulnerable: 0,
      growing: 0,
    },
    items: [],
    enemies: cells
      .filter((c) => c.ch === "w" || c.ch === "f")
      .map((c) => ({
        kind: c.ch === "w" ? ("w" as const) : ("f" as const),
        x: c.x,
        y: c.y,
        vx: -ENEMY_SPEED,
        homeX: c.x,
      })),
  };
};

export const initialState = (stage: number): State => ({
  ...loadStage(stage, 0, LIVES),
  phase: "title",
});

export const cameraX = (s: State): number =>
  Math.min(Math.max(s.player.x + PLAYER_W / 2 - VIEW_COLS / 2, 0), widthOf(s.tiles) - VIEW_COLS);

// Walkers turn at walls, hazards and ledges; flyers turn at walls and at the end of their patrol.
const stepEnemy = (tiles: Tiles, e: Enemy): Enemy => {
  const nx = e.x + e.vx * DT;
  const col = Math.floor(e.vx > 0 ? nx + 1 - EPS : nx);
  const row = Math.floor(e.y);
  const ahead = tileAt(tiles, col, row);
  const turn =
    isSolid(ahead) ||
    ahead === "^" ||
    (e.kind === "w" ? !isSolid(tileAt(tiles, col, row + 1)) : Math.abs(nx - e.homeX) > FLY_RANGE);
  return turn ? { ...e, vx: -e.vx } : { ...e, x: nx };
};

const stepItem = (tiles: Tiles, i: Item): Item => {
  const vy = Math.min(MAX_FALL, i.vy + GRAVITY * DT);
  const tryX = i.x + i.vx * DT;
  const hitX = blocked(tiles, tryX, i.y, ITEM_SIZE, ITEM_SIZE);
  const x = hitX ? i.x : tryX;
  const tryY = i.y + vy * DT;
  const hitY = blocked(tiles, x, tryY, ITEM_SIZE, ITEM_SIZE);
  const y = !hitY ? tryY : vy > 0 ? Math.floor(tryY + ITEM_SIZE) - ITEM_SIZE : Math.floor(tryY) + 1;
  return { x, y, vx: hitX ? -i.vx : i.vx, vy: hitY ? 0 : vy };
};

const stepPlaying = (s: State, input: Input): State => {
  const p = s.player;
  const h = heightOf(p);
  const buffer = input.jumpPressed ? BUFFER : p.buffer - DT;
  const jumped = buffer > 0 && p.coyote > 0;
  const target = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * MOVE;
  const vx = p.vx + (target - p.vx) * Math.min(1, ACCEL * DT);
  // Releasing jump early cuts the rise short, so a tap is a hop and a hold is a full jump.
  const vyHeld = jumped ? -JUMP : !input.jump && p.vy < -JUMP_CUT ? -JUMP_CUT : p.vy;
  const vy = Math.min(MAX_FALL, vyHeld + GRAVITY * DT);

  const tryX = p.x + vx * DT;
  const hitX = blocked(s.tiles, tryX, p.y, PLAYER_W, h);
  const x = !hitX ? tryX : vx > 0 ? Math.floor(tryX + PLAYER_W) - PLAYER_W : Math.floor(tryX) + 1;
  const tryY = p.y + vy * DT;
  const hitY = blocked(s.tiles, x, tryY, PLAYER_W, h);
  const landedY = !hitY ? tryY : vy > 0 ? Math.floor(tryY + h) - h : Math.floor(tryY) + 1;
  const onGround = hitY && vy > 0;

  // Bumping a gift box from below: "G" pays a coin, "M" releases a teddy.
  const headRow = Math.floor(tryY);
  const box = fromNullable(
    hitY && vy < 0
      ? [x + PLAYER_W / 2, x, x + PLAYER_W - EPS]
          .map(Math.floor)
          .find((tx) => "GM".includes(tileAt(s.tiles, tx, headRow)))
      : null,
  );
  const boxKind = box.some ? tileAt(s.tiles, box.value, headRow) : " ";
  const bumped = box.some ? setTile(s.tiles, box.value, headRow, "U") : s.tiles;

  const touched = cellsIn(x, landedY, PLAYER_W, h);
  const coinCells = touched.filter((c) => tileAt(bumped, c.tx, c.ty) === "o");
  const tiles = coinCells.reduce((t, c) => setTile(t, c.tx, c.ty, " "), bumped);

  const items = s.items.map((i) => stepItem(tiles, i)).filter((i) => i.y < tiles.length);
  const caught = items.filter((i) => touchesItem(x, landedY, h, i));
  const released =
    box.some && boxKind === "M"
      ? [{ x: box.value + (1 - ITEM_SIZE) / 2, y: headRow - ITEM_SIZE, vx: ITEM_SPEED, vy: 0 }]
      : [];

  const enemies = s.enemies.map((e) => stepEnemy(tiles, e));
  const hit = enemies.filter((e) => touchesEnemy(x, landedY, h, e));
  // A stomp needs the player falling with feet above the enemy's middle on the previous tick.
  const stomped = hit.filter((e) => vy > 0 && p.y + h <= e.y + 0.5);
  const struck =
    p.invulnerable <= 0 &&
    (hit.length > stomped.length ||
      cellsIn(x + 0.15, landedY + 0.15, PLAYER_W - 0.3, h - 0.3).some(
        (c) => tileAt(tiles, c.tx, c.ty) === "^",
      ));
  const fell = landedY > tiles.length;
  // A big player survives one hit by shrinking; falling out of the map is always fatal.
  const shrank = struck && p.big;
  const hurt = fell || (struck && !p.big);
  const grew = caught.length > 0 && !p.big;
  const big = (p.big || grew) && !shrank;
  const reachedFlag = touched.some((c) => tileAt(tiles, c.tx, c.ty) === "F");

  const player: Player = {
    x,
    // Feet stay where they are when the player's height changes.
    y: landedY + h - heightOf({ big }),
    vx: hitX ? 0 : vx,
    vy: stomped.length > 0 ? -BOUNCE : hitY ? 0 : vy,
    onGround,
    coyote: jumped ? 0 : onGround ? COYOTE : p.coyote - DT,
    buffer: jumped ? 0 : buffer,
    facing: target > 0 ? 1 : target < 0 ? -1 : p.facing,
    big,
    invulnerable: shrank ? INVULNERABLE : Math.max(0, p.invulnerable - DT),
    growing: grew ? GROW_TIME : shrank ? 0 : Math.max(0, p.growing - DT),
  };
  const next: State = {
    ...s,
    tiles,
    player,
    enemies: enemies.filter((e) => !stomped.includes(e)),
    items: [...items.filter((i) => !caught.includes(i)), ...released],
    coins: s.coins + coinCells.length + (boxKind === "G" ? 1 : 0),
    fx: [
      ...s.fx.map((f) => ({ ...f, age: f.age + DT })).filter((f) => f.age < 0.5),
      ...(box.some && boxKind === "G"
        ? [{ glyph: "🪙", x: box.value, y: headRow - 1, age: 0 }]
        : []),
      ...stomped.map((e) => ({ glyph: "💥", x: e.x, y: e.y, age: 0 })),
      ...caught.map((i) => ({ glyph: "✨", x: i.x, y: i.y, age: 0 })),
    ],
  };
  return hurt
    ? {
        ...next,
        phase: "dead",
        lives: s.lives - 1,
        timer: 1,
        player: { ...player, vx: 0, vy: -10 },
      }
    : reachedFlag
      ? { ...next, phase: "clear", timer: 1.5 }
      : next;
};

// The losing animation: the player pops up and drops through the floor, then the stage reloads.
const stepDead = (s: State): State =>
  s.timer > 0
    ? {
        ...s,
        timer: s.timer - DT,
        player: { ...s.player, y: s.player.y + s.player.vy * DT, vy: s.player.vy + GRAVITY * DT },
      }
    : s.lives > 0
      ? loadStage(s.stage, s.total, s.lives) // the stage's coins are lost; the total is kept
      : { ...s, phase: "over" };

// Clearing a stage is the only moment its coins are added to the whole-game total.
const stepClear = (s: State): State =>
  s.timer > 0
    ? { ...s, timer: s.timer - DT }
    : s.stage + 1 < STAGES.length
      ? loadStage(s.stage + 1, s.total + s.coins, s.lives, s.player.big)
      : { ...s, phase: "won", total: s.total + s.coins };

// The two outcomes worth telling someone about. `stage` counts from 1.
export type GameEvent = {
  readonly kind: "game_over" | "all_clear";
  readonly stage: number;
  readonly total: number;
  readonly lives: number;
};

// An event exists only on the tick where the game enters "game over" or "all clear".
export const gameEvent = (before: State, after: State): Option<GameEvent> => {
  const detail = { stage: after.stage + 1, total: after.total, lives: after.lives };
  return before.phase === after.phase
    ? none
    : after.phase === "over"
      ? some({ kind: "game_over", ...detail })
      : after.phase === "won"
        ? some({ kind: "all_clear", ...detail })
        : none;
};

export const step = (s: State, input: Input): State =>
  s.phase === "playing"
    ? stepPlaying(s, input)
    : s.phase === "dead"
      ? stepDead(s)
      : s.phase === "clear"
        ? stepClear(s)
        : input.start
          ? loadStage(s.phase === "won" ? 0 : s.stage, 0, LIVES)
          : s;
