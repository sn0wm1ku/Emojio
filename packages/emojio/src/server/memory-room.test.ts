// Small tests for the in-memory room the Cloudflare Durable Object holds.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { memoryRoom } from "./memory-room.ts";

const OVER = { kind: "game_over" as const, stage: 1, total: 0, lives: 0 };
const CLEAR = { kind: "all_clear" as const, stage: 2, total: 19, lives: 3 };

test("a waiting model receives the event at once, and the report is delivered", async () => {
  const room = memoryRoom();
  const waiting = room.nextEvent("w1", 1000);
  assert.equal(await room.report(OVER, 0), true);
  const got = await waiting;
  assert.deepEqual(got.some && got.value.value, OVER);
});

test("an event reported between two waits is held for the next wait, once", async () => {
  const room = memoryRoom();
  const reporting = room.report(CLEAR, 1000);
  await sleep(50);
  const got = await room.nextEvent("w1", 1000);
  assert.deepEqual(got.some && got.value.value, CLEAR);
  assert.equal(await reporting, true);
  // The model has now seen it, so the next wait stays open and ends empty.
  assert.equal((await room.nextEvent("w2", 50)).some, false);
});

test("a report nobody comes back for is undelivered after the grace period", async () => {
  const room = memoryRoom();
  assert.equal(await room.report(OVER, 50), false);
});

test("a cancelled wait ends empty and does not take a later event", async () => {
  const room = memoryRoom();
  const waiting = room.nextEvent("w1", 5000);
  room.cancel("w1");
  assert.equal((await waiting).some, false);
  assert.equal(await room.report(OVER, 50), false);
});

test("the view gets words newer than the ones it shows, and a close instruction", async () => {
  const room = memoryRoom();
  const listening = room.nextMessage("v1", "", 1000);
  assert.equal(await room.say({ say: "Hello", close: false }, 0), true);
  const first = await listening;
  assert.ok(first.some);
  assert.equal(first.value.value.say, "Hello");
  // Nothing newer than what it shows: the long-poll ends empty.
  assert.equal((await room.nextMessage("v2", first.value.id, 50)).some, false);
  // Words said while the view is between polls are there when it comes back.
  const closing = room.say({ close: true }, 1000);
  const next = await room.nextMessage("v3", first.value.id, 1000);
  assert.deepEqual(next.some && next.value.value, { close: true });
  assert.equal(await closing, true);
});

test("words and events do not cross, and a new game forgets the old one", async () => {
  const room = memoryRoom();
  void room.say({ say: "Hi", close: false }, 0);
  assert.equal((await room.nextEvent("w1", 50)).some, false);
  void room.report(OVER, 0);
  room.start();
  assert.equal((await room.nextEvent("w2", 50)).some, false);
  assert.equal((await room.nextMessage("v1", "", 50)).some, false);
});

test("empty waits are counted in a row and an event resets the count", () => {
  const room = memoryRoom();
  assert.deepEqual(
    [false, false, true, false].map((had) => room.countEmptyWaits(had)),
    [1, 2, 0, 1],
  );
});
