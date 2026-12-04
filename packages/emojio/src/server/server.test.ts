// Medium test: starts the real server as a child process and talks MCP to it over stdio.
// It needs the built game page, so `pnpm build` must run first (`pnpm run check` does).
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import {
  createTaskSessionFromClient,
  resultFromTaskOutcome,
  toolDeclarationFromMcpTool,
} from "@modelcontextprotocol/ext-tasks/client";
import { z } from "zod";
import { gameIdIn } from "../game-id.ts";

const SERVER = join(import.meta.dirname, "main.ts");
const VIEW_URI = "ui://emojio/mcp-app.html";

// Every server gets a private directory for its rooms unless a test shares one on purpose,
// so tests running side by side cannot hear each other's events.
const privateDir = (): string => mkdtempSync(join(tmpdir(), "emojio-test-"));

// The grace period (how long a post waits for the other side to come back) is kept short so
// the "nobody there" tests stay quick; the gap test asks for a longer one.
const connect = async (stateDir: string, graceMs = 300): Promise<Client> => {
  const client = new Client({ name: "emojio-test", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [SERVER],
      stderr: "ignore",
      env: {
        ...getDefaultEnvironment(),
        EMOJIO_STATE_DIR: stateDir,
        EMOJIO_GRACE_MS: String(graceMs),
      },
    }),
  );
  return client;
};

// Two copies of the server sharing one directory, as Claude Desktop runs them: one for the
// model's calls, one for the game view's. Both are closed when the test ends, pass or fail.
const pair = async (
  t: TestContext,
  graceMs = 300,
): Promise<{ readonly modelSide: Client; readonly viewSide: Client }> => {
  const shared = privateDir();
  const modelSide = await connect(shared, graceMs);
  const viewSide = await connect(shared, graceMs);
  t.after(() => Promise.all([modelSide.close(), viewSide.close()]));
  return { modelSide, viewSide };
};

const withServer = async <T>(use: (client: Client) => Promise<T>): Promise<T> => {
  const client = await connect(privateDir());
  return use(client).finally(() => client.close());
};

const textOf = (result: Awaited<ReturnType<Client["callTool"]>>): string =>
  JSON.stringify(result.content);

// Opens a game and returns its id, read from the result the way the game view reads it.
const play = async (client: Client, args: Readonly<Record<string, unknown>> = {}) => {
  const result = await client.callTool({ name: "play-emojio", arguments: { ...args } });
  const game = gameIdIn(textOf(result));
  assert.ok(game.some, "play-emojio returns a game id");
  return { game: game.value, text: textOf(result) };
};

const EVENT = { stage: 2, total: 12, lives: 0 };

// A wait registers a moment after the call; a real game takes far longer than this to end.
const report = (client: Client, game: string, kind: "game_over" | "all_clear"): Promise<string> =>
  sleep(500)
    .then(() =>
      client.callTool({
        name: "report-emojio-event",
        arguments: { game, event: { kind, ...EVENT } },
      }),
    )
    .then(textOf);

const nextSpeech = (client: Client, game: string, seen: string): Promise<unknown> =>
  client.callTool({ name: "next-emojio-speech", arguments: { game, seen } }).then((result) => {
    const [first] = result.content;
    return first?.type === "text" ? (JSON.parse(first.text) as unknown) : {};
  });

const rejects = (client: Client, name: string, args: Readonly<Record<string, unknown>>) =>
  client.callTool({ name, arguments: { ...args } }).then(
    (result) => result.isError === true,
    () => true,
  );

// What broke a real run: a 50-second wait timed out, and the game ended before the model had
// called again. The report must hold on for the next wait, and that wait must return the
// event even though it happened before the wait began.
test("an event that arrives between two waits is held and given to the next wait", async (t) => {
  const { modelSide, viewSide } = await pair(t, 5000);
  const { game } = await play(modelSide);

  const reported = viewSide.callTool({
    name: "report-emojio-event",
    arguments: { game, event: { kind: "all_clear", stage: 2, total: 19, lives: 3 } },
  });
  await sleep(1500);
  const waited = await modelSide.callTool({ name: "await-emojio-event", arguments: { game } });
  assert.match(textOf(waited), /ALL CLEAR/);
  assert.match(textOf(await reported), /"delivered"/);

  // The same event is not handed out twice.
  const again = modelSide.callTool(
    { name: "await-emojio-event", arguments: { game } },
    { timeout: 1500 },
  );
  await assert.rejects(again, "the second wait is still open after 1.5 seconds");
});

test("a harness can launch the server with `pnpm dev` from the repository root", async () => {
  const client = new Client({ name: "emojio-test", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: "pnpm",
      args: ["dev"],
      cwd: join(import.meta.dirname, "../../../.."),
      stderr: "ignore",
    }),
  );
  const { tools } = await client.listTools().finally(() => client.close());
  assert.equal(tools[0]?.name, "play-emojio");
});

test("the server offers the game tool, the wait tool and the view's two tools", () =>
  withServer(async (client) => {
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((tool) => tool.name),
      [
        "play-emojio",
        "await-emojio-event",
        "end-emojio",
        "report-emojio-event",
        "next-emojio-speech",
      ],
    );
    const [open, wait, end, reportTool, speechTool] = tools;
    // The model can see the closing tool; it carries no view-only marker.
    assert.equal(end?._meta?.["ui"], undefined);
    assert.deepEqual(open?._meta?.["ui"], { resourceUri: VIEW_URI });
    // Only the wait tool may run as a task, and only the view may call its two tools.
    assert.deepEqual(wait?.execution, { taskSupport: "optional" });
    assert.equal(open?.execution, undefined);
    const viewOnly = { resourceUri: VIEW_URI, visibility: ["app"] };
    assert.deepEqual(reportTool?._meta?.["ui"], viewOnly);
    assert.deepEqual(speechTool?._meta?.["ui"], viewOnly);
  }));

// What a connector directory checks on every tool: a title, a read-only or destructive hint,
// a short name, and a description that says what the tool does rather than how to behave.
test("every tool is titled and annotated, and its description describes the tool", () =>
  withServer(async (client) => {
    const { tools } = await client.listTools();
    tools.forEach((tool) => {
      assert.ok(tool.title, `${tool.name} has a title`);
      assert.ok(tool.name.length <= 64);
      const hints = tool.annotations ?? {};
      // The directory's portal reads the title from the annotations.
      assert.equal(hints.title, tool.title, `${tool.name} repeats its title in its annotations`);
      assert.ok(
        hints.readOnlyHint === true || hints.destructiveHint !== undefined,
        `${tool.name} says whether it only reads or may destroy`,
      );
      assert.doesNotMatch(tool.description ?? "", /You are|Be warm|right now|Do not write/);
    });
  }));

// On a shared server many people play at once; a game id is what keeps them apart.
test("each game has its own id, and one game does not hear another's event", () =>
  withServer(async (client) => {
    const mine = await play(client);
    const theirs = await play(client);
    assert.notEqual(mine.game, theirs.game);

    const waiting = client.callTool(
      { name: "await-emojio-event", arguments: { game: mine.game } },
      { timeout: 2500 },
    );
    assert.match(await report(client, theirs.game, "all_clear"), /"undelivered"/);
    await assert.rejects(waiting, "my wait is still open after their game ended");
  }));

test("a tool call without a real game id is rejected", () =>
  withServer(async (client) => {
    assert.equal(await rejects(client, "await-emojio-event", {}), true);
    assert.equal(await rejects(client, "await-emojio-event", { game: "../../etc" }), true);
    assert.equal(await rejects(client, "end-emojio", { game: "1" }), true);
    assert.equal(await rejects(client, "next-emojio-speech", { game: "x", seen: "" }), true);
  }));

// The other direction across the two copies: the model's words reach the game view.
test("what the model says to one server copy reaches the view's long-poll on another", async (t) => {
  const { modelSide, viewSide } = await pair(t);
  const { game } = await play(modelSide);

  const listening = nextSpeech(viewSide, game, "");
  const waiting = modelSide.callTool({
    name: "await-emojio-event",
    arguments: { game, say: "やってみよう！ ← → で移動、スペースでジャンプ。" },
  });
  const heard = z.object({ id: z.string(), say: z.string() }).parse(await listening);
  assert.equal(heard.say, "やってみよう！ ← → で移動、スペースでジャンプ。");

  // The same wait still delivers the game's event afterwards.
  assert.match(await report(viewSide, game, "game_over"), /"delivered"/);
  assert.match(textOf(await waiting), /GAME OVER/);
});

// The view never closes by itself: the model's end-emojio call is what tells it to.
test("the model's closing call reaches the view as a close instruction with its last line", async (t) => {
  const { modelSide, viewSide } = await pair(t);
  const { game } = await play(modelSide);

  const listening = nextSpeech(viewSide, game, "");
  await sleep(300);
  const closing = await modelSide.callTool({
    name: "end-emojio",
    arguments: { game, say: "Bravo ! 19 pièces et 3 vies." },
  });
  assert.match(textOf(closing), /The game window is closing/);
  assert.deepEqual(z.object({ say: z.string(), close: z.boolean() }).parse(await listening), {
    say: "Bravo ! 19 pièces et 3 vies.",
    close: true,
  });
});

test("closing with no game window listening is reported as not confirmed", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    const closing = await client.callTool({ name: "end-emojio", arguments: { game } });
    assert.match(textOf(closing), /NOT CONFIRMED/);
    assert.match(textOf(closing), /Do not call end-emojio again/);
  }));

// A client that never runs the game view (reported from mobile): the model must hear at once
// that its words were not seen, rather than wait while the user sees nothing.
test("words no game window receives return NOT SHOWN at once, telling the model to use the chat", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    const waited = await client.callTool(
      { name: "await-emojio-event", arguments: { game, say: "Hello" } },
      { timeout: 3000 },
    );
    assert.match(textOf(waited), /NOT SHOWN/);
    assert.match(textOf(waited), /Write the same words in the chat now/);
    // That wait has stopped listening, so a later event falls back to the view's chat draft.
    assert.match(await report(client, game, "game_over"), /"undelivered"/);
  }));

test("words already on screen are not sent to the view again", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    const waiting = client.callTool({
      name: "await-emojio-event",
      arguments: { game, say: "Hello" },
    });
    const first = z
      .object({ id: z.string(), say: z.string() })
      .parse(await nextSpeech(client, game, ""));
    await report(client, game, "all_clear");
    await waiting;
    // Asked again with that id, and with nothing newer, the long-poll stays open.
    const again = client.callTool(
      { name: "next-emojio-speech", arguments: { game, seen: first.id } },
      { timeout: 1500 },
    );
    await assert.rejects(again, "the long-poll is still open after 1.5 seconds");
  }));

test("speech that is empty, too long or not text is rejected", () =>
  withServer(async (client) => {
    const game = randomUUID();
    assert.equal(await rejects(client, "await-emojio-event", { game, say: "   " }), true);
    assert.equal(await rejects(client, "await-emojio-event", { game, say: "x".repeat(601) }), true);
    assert.equal(await rejects(client, "await-emojio-event", { game, say: 42 }), true);
  }));

// Claude Desktop runs two copies of the server: one takes the model's calls, the other the
// game view's. The event has to cross from one process to the other.
test("an event reported to one server copy reaches a wait in another copy", async (t) => {
  const { modelSide, viewSide } = await pair(t);
  const { game } = await play(modelSide);
  const waiting = modelSide.callTool({ name: "await-emojio-event", arguments: { game } });
  assert.match(await report(viewSide, game, "all_clear"), /"delivered"/);
  assert.match(textOf(await waiting), /ALL CLEAR/);
});

test("a game event with nobody waiting is reported back as undelivered", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    assert.match(await report(client, game, "game_over"), /"undelivered"/);
  }));

test("without a task, the wait is a plain call that returns the game's event", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    const waiting = client.callTool({ name: "await-emojio-event", arguments: { game } });
    assert.match(await report(client, game, "game_over"), /"delivered"/);
    const result = textOf(await waiting);
    assert.match(result, /GAME OVER/);
    assert.match(result, /stage 2 of 2 \(Lava Cave\), with 12 coins banked/);
    assert.match(result, /Call await-emojio-event again right now/);
    // Stage 2's own tip is passed on, so the encouragement can be specific.
    assert.match(result, /walk under the ghost/);
  }));

const waitAsTask = async (client: Client, game: string) => {
  const { tools } = await client.listTools();
  const waitTool = tools.find((tool) => tool.name === "await-emojio-event");
  assert.ok(waitTool);
  const session = createTaskSessionFromClient(client, { endpointId: "emojio-test" });
  const execution = await session.callTool(
    "await-emojio-event",
    { game },
    { declaration: toolDeclarationFromMcpTool(waitTool), task: { preference: "prefer" } },
  );
  assert.equal(execution.kind, "task");
  return { session, execution };
};

test("as a task, the wait returns a handle at once and the event becomes its result", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    const { session, execution } = await waitAsTask(client, game);
    assert.match(await report(client, game, "all_clear"), /"delivered"/);
    const { outcome } = await execution.settle();
    assert.equal(outcome.status, "completed");
    const result = JSON.stringify(resultFromTaskOutcome(outcome));
    assert.match(result, /ALL CLEAR/);
    assert.match(result, /banked 12 coins/);
    await session.close();
  }));

test("a cancelled task stops waiting, so a later event is undelivered", () =>
  withServer(async (client) => {
    const { game } = await play(client);
    const { session, execution } = await waitAsTask(client, game);
    await execution.cancel();
    const { outcome } = await execution.settle();
    assert.equal(outcome.status, "cancelled");
    assert.match(await report(client, game, "game_over"), /"undelivered"/);
    await session.close();
  }));

test("a report with out-of-range or unknown fields is rejected", () =>
  withServer(async (client) => {
    const game = randomUUID();
    const good = { kind: "game_over", stage: 1, total: 0, lives: 0 };
    const rejected = (event: Readonly<Record<string, unknown>>): Promise<boolean> =>
      rejects(client, "report-emojio-event", { game, event });
    assert.equal(await rejected({ ...good, kind: "paused" }), true);
    assert.equal(await rejected({ ...good, stage: 3 }), true);
    assert.equal(await rejected({ ...good, total: -1 }), true);
    assert.equal(await rejected({ ...good, note: "hi" }), true);
  }));

test("the game page is one self-contained MCP App HTML document", () =>
  withServer(async (client) => {
    const { contents } = await client.readResource({ uri: VIEW_URI });
    const page = contents[0];
    assert.equal(page?.mimeType, "text/html;profile=mcp-app");
    const html = page && "text" in page ? page.text : "";
    assert.match(html, /<canvas/);
    // The host sandbox blocks network loads, so nothing may be fetched from outside.
    assert.doesNotMatch(html, /<(script|link|img)[^>]+(src|href)=["']https?:/);
  }));

test("opening the game on stage 2 reports the stage by name", () =>
  withServer(async (client) => {
    assert.match((await play(client, { stage: 2 })).text, /stage 2 of 2 \(Lava Cave\)/);
  }));

test("opening the game with no arguments starts on stage 1", () =>
  withServer(async (client) => {
    assert.match((await play(client)).text, /stage 1 of 2 \(Sunny Meadow\)/);
  }));

test("out-of-range, non-integer and unknown arguments are rejected", () =>
  withServer(async (client) => {
    assert.equal(await rejects(client, "play-emojio", { stage: 0 }), true);
    assert.equal(await rejects(client, "play-emojio", { stage: 3 }), true);
    assert.equal(await rejects(client, "play-emojio", { stage: 1.5 }), true);
    assert.equal(await rejects(client, "play-emojio", { stage: "2" }), true);
    assert.equal(await rejects(client, "play-emojio", { level: 2 }), true);
  }));
