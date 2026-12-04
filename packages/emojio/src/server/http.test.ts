// Large test: plays the model's part and the game view's part against a running HTTP server,
// local (`pnpm dev:http`) or deployed. It is skipped unless EMOJIO_HTTP_URL names the server:
//   EMOJIO_HTTP_URL=http://127.0.0.1:8788/mcp pnpm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { gameIdIn } from "../game-id.ts";

const URL_TEXT = process.env["EMOJIO_HTTP_URL"] ?? "";
const skip = URL_TEXT === "" ? "set EMOJIO_HTTP_URL to run" : false;

const connect = async (): Promise<Client> => {
  const client = new Client({ name: "emojio-http-test", version: "0.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(URL_TEXT)));
  return client;
};

const textOf = (result: Awaited<ReturnType<Client["callTool"]>>): string =>
  JSON.stringify(result.content);

test("over HTTP, two separate clients meet in one game's room", { skip }, async (t) => {
  // As in a real host: the model and the game view are separate connections.
  const model = await connect();
  const view = await connect();
  t.after(() => Promise.all([model.close(), view.close()]));

  const { tools } = await model.listTools();
  assert.equal(tools.length, 5);
  const page = await model.readResource({ uri: "ui://emojio/mcp-app.html" });
  assert.equal(page.contents[0]?.mimeType, "text/html;profile=mcp-app");

  const opened = await model.callTool({ name: "play-emojio", arguments: {} });
  const game = gameIdIn(textOf(opened));
  assert.ok(game.some);
  const id = game.value;

  // The model's words reach the view.
  const listening = view.callTool({
    name: "next-emojio-speech",
    arguments: { game: id, seen: "" },
  });
  const waiting = model.callTool({
    name: "await-emojio-event",
    arguments: { game: id, say: "ようこそ！" },
  });
  const heard = textOf(await listening);
  assert.match(heard, /ようこそ/);

  // The game's event reaches the model's open wait.
  const event = { kind: "game_over", stage: 1, total: 0, lives: 0 };
  const reported = await view.callTool({
    name: "report-emojio-event",
    arguments: { game: id, event },
  });
  assert.match(textOf(reported), /"delivered"/);
  assert.match(textOf(await waiting), /GAME OVER/);

  // An event that lands between two waits is held for the next one.
  const late = view.callTool({
    name: "report-emojio-event",
    arguments: { game: id, event: { kind: "all_clear", stage: 2, total: 19, lives: 3 } },
  });
  await sleep(1000);
  const next = await model.callTool({ name: "await-emojio-event", arguments: { game: id } });
  assert.match(textOf(next), /ALL CLEAR/);
  assert.match(textOf(await late), /"delivered"/);

  // The model closes the game; the view is told.
  const shown = /\\"id\\":\\"([^\\"]+)\\"/.exec(heard)?.[1] ?? "";
  assert.notEqual(shown, "");
  const closing = view.callTool({
    name: "next-emojio-speech",
    arguments: { game: id, seen: shown },
  });
  await sleep(500);
  const ended = await model.callTool({ name: "end-emojio", arguments: { game: id, say: "Bravo" } });
  assert.match(textOf(ended), /The game window is closing/);
  assert.match(textOf(await closing), /Bravo.*close\\":true/);
});

// On the Worker the room is a Durable Object, reached by RPC. A wait given up just before the
// answer must still be cancelled there, or a later report would claim it was delivered.
test(
  "over HTTP, words no view receives return NOT SHOWN and the wait stops listening",
  { skip },
  async (t) => {
    const model = await connect();
    t.after(() => model.close());
    const opened = await model.callTool({ name: "play-emojio", arguments: {} });
    const game = gameIdIn(textOf(opened));
    assert.ok(game.some);

    const waited = await model.callTool(
      { name: "await-emojio-event", arguments: { game: game.value, say: "Hello" } },
      { timeout: 20000 },
    );
    assert.match(textOf(waited), /NOT SHOWN/);
    await sleep(500);
    const reported = await model.callTool({
      name: "report-emojio-event",
      arguments: { game: game.value, event: { kind: "game_over", stage: 1, total: 0, lives: 0 } },
    });
    assert.match(textOf(reported), /"undelivered"/);
  },
);
