// Small tests only: no network, no disk, no sleep. Run with `pnpm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { none, some, type Option } from "../fp.ts";
import {
  cameraX,
  GROW_TIME,
  heightOf,
  initialState,
  ITEM_SIZE,
  loadStage,
  step,
  tileAt,
  widthOf,
  LIVES,
  VIEW_COLS,
  type Input,
  type State,
} from "./game.ts";
import { STAGES } from "./levels.ts";

const input = (over: Partial<Input>): Input => ({
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  start: false,
  ...over,
});

const IDLE = input({});
const WALK = input({ right: true });
const JUMP = input({ right: true, jump: true, jumpPressed: true });

const run = (s: State, i: Input, frames: number): State =>
  Array.from({ length: frames }).reduce<State>(
    (acc, _, n) =>
      acc.phase === "playing" ? step(acc, n === 0 ? i : { ...i, jumpPressed: false }) : acc,
    s,
  );

// A look-ahead bot. On the ground it walks if a short step forward is safe and makes progress,
// jumps if a full jump is safe, and otherwise waits. It proves a stage can be finished without
// losing a life.
const safe = (s: State, i: Input, frames: number): Option<State> => {
  const end = run(run(s, i, frames), IDLE, 30);
  return end.phase === "dead" ? none : some(end);
};

const choose = (s: State): Input => {
  const walked = safe(s, WALK, 8);
  const progressed =
    walked.some && (walked.value.phase === "clear" || walked.value.player.x > s.player.x + 0.3);
  return progressed ? WALK : safe(s, JUMP, 50).some ? JUMP : IDLE;
};

const botPlay = (stage: number, frames: number): State =>
  Array.from({ length: frames }).reduce<{ readonly s: State; readonly i: Input }>(
    ({ s, i }) => {
      if (s.phase !== "playing") return { s, i };
      const next = s.player.onGround ? choose(s) : { ...i, jumpPressed: false };
      return { s: step(s, next), i: next };
    },
    { s: loadStage(stage, 0, LIVES), i: WALK },
  ).s;

test("every stage is a well-formed 12-row grid with one start and one flag", () => {
  STAGES.forEach(({ name, rows }) => {
    assert.equal(rows.length, 12, name);
    rows.forEach((row) => assert.equal(row.length, widthOf(rows), `${name}: "${row}"`));
    const all = rows.join("");
    assert.equal(all.split("P").length - 1, 1, `${name}: player starts`);
    assert.equal(all.split("F").length - 1, 1, `${name}: flags`);
  });
});

STAGES.forEach(({ name }, stage) => {
  test(`${name} can be finished without losing a life`, () => {
    const end = botPlay(stage, 3600);
    assert.equal(end.phase, "clear", `stopped at x=${end.player.x.toFixed(1)} in ${end.phase}`);
    assert.equal(end.lives, LIVES);
  });
});

test("walking right without jumping costs a life", () => {
  const end = run(loadStage(0, 0, LIVES), WALK, 1200);
  assert.equal(end.phase, "dead");
  assert.equal(end.lives, LIVES - 1);
});

test("bumping a gift box from below pays one coin and uses the box up", () => {
  // Stage 1 has a gift box at column 6, row 7; the start is at column 1.
  const under = run(loadStage(0, 0, LIVES), WALK, 44);
  const after = run(under, input({ jump: true, jumpPressed: true }), 40);
  assert.equal(tileAt(after.tiles, 6, 7), "U", `player x=${under.player.x.toFixed(2)}`);
  assert.equal(after.coins, 1);
});

// A state with the player standing still on the opening ground of stage 1.
const standing = (): State => run(loadStage(0, 0, LIVES), IDLE, 10);
const feet = (s: State): number => s.player.y + heightOf(s.player);

test("catching a teddy makes the player big without moving their feet", () => {
  const s = standing();
  const teddy = { x: s.player.x, y: s.player.y, vx: 0, vy: 0 };
  const after = step({ ...s, items: [teddy] }, IDLE);
  assert.equal(after.player.big, true);
  assert.equal(after.items.length, 0);
  assert.ok(Math.abs(feet(after) - feet(s)) < 1e-9);
});

test("catching a teddy starts the grow animation, which then runs out", () => {
  const s = standing();
  const caught = step({ ...s, items: [{ x: s.player.x, y: s.player.y, vx: 0, vy: 0 }] }, IDLE);
  assert.equal(caught.player.growing, GROW_TIME);
  const midway = run(caught, IDLE, 10);
  assert.ok(midway.player.growing > 0 && midway.player.growing < GROW_TIME);
  assert.equal(run(caught, IDLE, 60).player.growing, 0);
});

test("bumping a teddy box releases a teddy instead of a coin", () => {
  // Stage 1 has a teddy box at column 32, row 5, above the plateau whose top is row 9.
  const s = loadStage(0, 0, LIVES);
  const under = { ...s, player: { ...s.player, x: 32.15, y: 9 - heightOf(s.player) } };
  const after = run(run(under, IDLE, 5), input({ jump: true, jumpPressed: true }), 30);
  assert.equal(tileAt(after.tiles, 32, 5), "U");
  assert.equal(after.items.length, 1);
  assert.equal(after.coins, 0);
});

test("a big player hit by an enemy shrinks and keeps the life; a small one loses it", () => {
  const s = standing();
  const enemy = { kind: "f" as const, x: s.player.x, y: 9, vx: 0, homeX: s.player.x };
  const small = step({ ...s, enemies: [enemy] }, IDLE);
  assert.deepEqual([small.phase, small.lives], ["dead", LIVES - 1]);

  const big = { ...s, player: { ...s.player, big: true, y: s.player.y - 0.7 }, enemies: [enemy] };
  const hit = step(big, IDLE);
  assert.deepEqual([hit.phase, hit.lives, hit.player.big], ["playing", LIVES, false]);
  // Still touching the enemy on the next ticks, but briefly invulnerable.
  assert.equal(run(hit, IDLE, 30).phase, "playing");
});

test("being big does not save the player from falling into a pit", () => {
  const s = loadStage(0, 0, LIVES);
  const end = run({ ...s, player: { ...s.player, big: true, y: s.player.y - 0.7 } }, WALK, 1200);
  assert.equal(end.phase, "dead");
});

test("a teddy walks off its box, lands on the ground and keeps going", () => {
  const s = loadStage(0, 0, LIVES);
  const dropped = run({ ...s, items: [{ x: 3, y: 5, vx: 2.5, vy: 0 }] }, IDLE, 60);
  const [item] = dropped.items;
  assert.ok(item && item.x > 3 && Math.abs(item.y + ITEM_SIZE - 10) < 1e-9);
});

const idle = (s: State, frames: number): State =>
  Array.from({ length: frames }).reduce<State>((acc) => step(acc, IDLE), s);

test("losing a life resets the stage's coins but keeps the whole-game total", () => {
  // Start with 7 coins banked, bump the gift box for one stage coin, then walk into the pit.
  const under = run(loadStage(0, 7, LIVES), WALK, 44);
  const richer = run(under, input({ jump: true, jumpPressed: true }), 40);
  assert.deepEqual([richer.coins, richer.total], [1, 7]);
  const dead = run(richer, WALK, 1200);
  assert.equal(dead.phase, "dead");
  const retry = idle(dead, 120);
  assert.deepEqual(
    [retry.phase, retry.coins, retry.total, retry.lives],
    ["playing", 0, 7, LIVES - 1],
  );
});

test("clearing a stage banks its coins into the total and starts the next stage at zero", () => {
  const cleared = { ...botPlay(0, 3600), coins: 4, total: 3 };
  assert.equal(cleared.phase, "clear");
  // Nothing is banked until the clear finishes.
  assert.deepEqual([step(cleared, IDLE).coins, step(cleared, IDLE).total], [4, 3]);
  const next = idle(cleared, 120);
  assert.deepEqual([next.phase, next.stage, next.coins, next.total], ["playing", 1, 0, 7]);
});

test("the game waits on the title screen until start is pressed", () => {
  const title = initialState(1);
  assert.equal(step(title, WALK).phase, "title");
  const started = step(title, input({ start: true }));
  assert.equal(started.phase, "playing");
  assert.equal(started.stage, 1);
});

test("losing the last life ends the game, and start retries the same stage", () => {
  const lastLife = run(loadStage(1, 5, 1), WALK, 1200);
  assert.equal(lastLife.lives, 0);
  const over = idle(lastLife, 120);
  assert.equal(over.phase, "over");
  const retry = step(over, input({ start: true }));
  assert.deepEqual(
    [retry.phase, retry.stage, retry.lives, retry.coins, retry.total],
    ["playing", 1, LIVES, 0, 0],
  );
});

test("clearing the last stage wins the game with the final stage's coins banked", () => {
  const cleared = { ...botPlay(STAGES.length - 1, 3600), coins: 5, total: 10 };
  const won = idle(cleared, 120);
  assert.deepEqual([won.phase, won.total], ["won", 15]);
});

test("asking for a stage that does not exist is a programmer error", () => {
  assert.throws(() => loadStage(STAGES.length, 0, LIVES), /no stage/);
  assert.throws(() => loadStage(-1, 0, LIVES), /no stage/);
});

test("outside the map: side edges are walls, above and below are open", () => {
  const { tiles } = loadStage(0, 0, LIVES);
  assert.equal(tileAt(tiles, -1, 5), "#");
  assert.equal(tileAt(tiles, widthOf(tiles), 5), "#");
  assert.equal(tileAt(tiles, 0, -1), " ");
  assert.equal(tileAt(tiles, 0, tiles.length), " ");
  assert.equal(tileAt(tiles, 0, tiles.length - 1), "#");
});

test("the camera follows the player but stops at both ends of the map", () => {
  const s = loadStage(0, 0, LIVES);
  const at = (x: number): number => cameraX({ ...s, player: { ...s.player, x } });
  assert.equal(at(0), 0);
  assert.equal(at(widthOf(s.tiles) - 1), widthOf(s.tiles) - VIEW_COLS);
  assert.ok(at(30) > 0 && at(30) < widthOf(s.tiles) - VIEW_COLS);
});
