// Small tests for game events and the fallback chat line.
import assert from "node:assert/strict";
import { test } from "node:test";
import { gameEvent, loadStage, LIVES, type Phase, type State } from "../game/game.ts";
import { gameIdIn } from "../game-id.ts";
import { chatLine } from "./report.ts";

const inPhase = (phase: Phase, over: Partial<State> = {}): State => ({
  ...loadStage(1, 12, LIVES),
  ...over,
  phase,
});

test("running out of lives is a game-over event with the stage and banked coins", () => {
  const event = gameEvent(inPhase("dead"), inPhase("over", { lives: 0 }));
  assert.deepEqual(event, {
    some: true,
    value: { kind: "game_over", stage: 2, total: 12, lives: 0 },
  });
});

test("clearing the last stage is an all-clear event with the total and lives left", () => {
  const event = gameEvent(inPhase("clear"), inPhase("won", { total: 31, lives: 2 }));
  assert.deepEqual(event, {
    some: true,
    value: { kind: "all_clear", stage: 2, total: 31, lives: 2 },
  });
});

test("there is no event while the phase stays the same or for other changes", () => {
  assert.equal(gameEvent(inPhase("over"), inPhase("over")).some, false);
  assert.equal(gameEvent(inPhase("won"), inPhase("won")).some, false);
  assert.equal(gameEvent(inPhase("title"), inPhase("playing")).some, false);
  assert.equal(gameEvent(inPhase("playing"), inPhase("dead")).some, false);
  assert.equal(gameEvent(inPhase("playing"), inPhase("clear")).some, false);
});

test("the view finds the game id in play-emojio's result, and nothing in other text", () => {
  const id = "3f2b8c1e-9a4d-4e6f-8b7a-0c1d2e3f4a5b";
  assert.deepEqual(gameIdIn(`GAME ID: ${id}\n\nEmojio is open`), { some: true, value: id });
  assert.equal(gameIdIn("GAME ID: not-an-id").some, false);
  assert.equal(gameIdIn("delivered").some, false);
});

test("the fallback chat line is short and made of symbols and numbers", () => {
  assert.equal(
    chatLine({ kind: "game_over", stage: 1, total: 0, lives: 0 }),
    "🎮 Emojio · GAME OVER · 🏁 1/2 · 🪙 0 · ❤️ 0",
  );
  assert.equal(
    chatLine({ kind: "all_clear", stage: 2, total: 31, lives: 2 }),
    "🎮 Emojio · ALL CLEAR · 🏁 2/2 · 🪙 31 · ❤️ 2",
  );
});
