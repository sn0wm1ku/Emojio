// Small tests for the drawing sizes. Nothing here touches a canvas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { GROW_TIME } from "../game/game.ts";
import { athleteScale } from "./render.ts";

const SMALL = athleteScale(false, 0);
const BIG = athleteScale(true, 0);

test("the athlete is drawn larger when big", () => {
  assert.ok(BIG > SMALL);
});

test("the grow animation starts at the small size and ends at the big size", () => {
  assert.equal(athleteScale(true, GROW_TIME), SMALL);
  assert.equal(athleteScale(true, 0), BIG);
  // Counting down past the end, or from more than the full time, stays in range.
  assert.equal(athleteScale(true, -1), BIG);
  assert.equal(athleteScale(true, GROW_TIME * 5), SMALL);
});

test("partway through, she overshoots the big size and never shrinks below small", () => {
  const frames = Array.from({ length: 42 }, (_, i) => athleteScale(true, GROW_TIME * (1 - i / 42)));
  assert.ok(Math.max(...frames) > BIG, "the swell overshoots");
  assert.ok(Math.min(...frames) >= SMALL - 1e-9, "it never dips under the small size");
});

test("a small athlete ignores the animation timer", () => {
  assert.equal(athleteScale(false, GROW_TIME / 2), SMALL);
});
