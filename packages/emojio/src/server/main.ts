// MCP server entry point for a local host (stdio). A thin shell around the server core in
// app.ts: it reads the built game page, keeps rooms as files on disk, adds MCP tasks, and
// connects the stdio transport. The Cloudflare entry point is worker.ts.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { some, type Result } from "../fp.ts";
import { buildServer, DEFAULT_TIMING } from "./app.ts";
import { fileRooms } from "./file-rooms.ts";
import {
  allowTasks,
  askedForTask,
  registerTaskHandlers,
  startTask,
  taskCapabilities,
  TASK_TTL_MS,
  watchForTaskRequests,
} from "./tasks.ts";

const VIEW_PATH = join(import.meta.dirname, "../../../../outputs/emojio/mcp-app.html");

// EMOJIO_GRACE_MS overrides both grace periods, so that tests of the "nobody there" paths
// stay quick.
const graceMs = (fallbackMs: number): number => {
  const set = Number(process.env["EMOJIO_GRACE_MS"] ?? "unset");
  return Number.isFinite(set) && set >= 0 ? set : fallbackMs;
};

// stdout carries the MCP protocol, so every log line goes to stderr as one JSON object.
const log = (event: string, detail: Readonly<Record<string, unknown>>): void =>
  console.error(JSON.stringify({ event, ...detail }));

const readView = (path: string): Promise<Result<string, string>> =>
  readFile(path, "utf8").then(
    (value) => ({ ok: true as const, value }),
    (cause: unknown) => ({
      ok: false as const,
      error: [String(cause), `cannot read the game page at ${path}; run "pnpm build" first`],
    }),
  );

const main = async (): Promise<void> => {
  const view = await readView(VIEW_PATH);
  if (!view.ok) {
    view.error.forEach((message) => log("startup_failed", { message }));
    process.exit(1);
  }

  const server = buildServer({
    ...DEFAULT_TIMING,
    modelGraceMs: graceMs(DEFAULT_TIMING.modelGraceMs),
    viewGraceMs: graceMs(DEFAULT_TIMING.viewGraceMs),
    rooms: fileRooms,
    viewHtml: view.value,
    newGameId: randomUUID,
    log,
    tasks: some({
      capabilities: taskCapabilities,
      ttlMs: TASK_TTL_MS,
      registerHandlers: registerTaskHandlers,
      allow: allowTasks,
      askedForTask,
      start: startTask,
    }),
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  watchForTaskRequests(transport);
  log("started", { transport: "stdio" });
};

// The one top-level catch-all: anything reaching it is a bug, so report it and stop.
main().catch((cause: unknown) => {
  log("crashed", { message: String(cause) });
  process.exit(1);
});
