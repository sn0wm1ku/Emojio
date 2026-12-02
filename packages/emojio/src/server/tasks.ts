// MCP Tasks (the 2025-11-25 wire protocol), written by hand because the SDK ships the task
// types but no runtime for them. A tool call that asks for a task gets a task handle back at
// once; the client then follows it with tasks/get, tasks/result and tasks/cancel.
//
// State lives in memory, so tasks last as long as this server process, which for a stdio
// server is as long as the host session.
import { randomUUID } from "node:crypto";
import {
  ProtocolError,
  ProtocolErrorCode,
  RELATED_TASK_META_KEY,
  type CallToolResult,
  type RegisteredTool,
  type RequestId,
  type Server,
  type Task,
  type Transport,
} from "@modelcontextprotocol/server";
import { z } from "zod";

export const TASK_TTL_MS = 30 * 60 * 1000;
const POLL_INTERVAL_MS = 2000;

export type Work = {
  readonly result: Promise<CallToolResult>;
  readonly cancel: () => void;
};

type Entry = { readonly task: Task; readonly work: Work };

// The server's mutable cells: the task table, and the ids of tools/call requests that asked
// to run as a task.
const entries = new Map<string, Entry>();
const taskRequests = new Set<RequestId>();

const taskParams = { params: z.object({ taskId: z.string() }) };

const isTerminal = (task: Task): boolean => task.status !== "working";

const find = (taskId: string): Entry => {
  const entry = entries.get(taskId);
  if (!entry) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Task not found");
  return entry;
};

export const taskCapabilities = { list: {}, cancel: {}, requests: { tools: { call: {} } } };

// Tools advertise task support through `execution`, which registerTool does not accept.
export const allowTasks = (tool: RegisteredTool): void => {
  tool.execution = { taskSupport: "optional" };
};

// A tool handler is not shown whether its caller asked for a task (the `task` field of the
// request params), so this watches incoming messages for it. Call after server.connect().
export const watchForTaskRequests = (transport: Transport): void => {
  const deliver = transport.onmessage;
  transport.onmessage = (message, extra) => {
    const request = z
      .object({ id: z.union([z.string(), z.number()]), params: z.object({ task: z.object({}) }) })
      .safeParse(message);
    if (request.success) taskRequests.add(request.data.id);
    deliver?.(message, extra);
  };
};

// True once per request id, so the id set cannot grow without bound.
export const askedForTask = (id: RequestId): boolean => taskRequests.delete(id);

export const startTask = (server: Server, work: Work): Task => {
  const now = new Date().toISOString();
  const task: Task = {
    taskId: randomUUID(),
    status: "working",
    ttl: TASK_TTL_MS,
    createdAt: now,
    lastUpdatedAt: now,
    pollInterval: POLL_INTERVAL_MS,
  };
  entries.set(task.taskId, { task, work });

  const finish = (status: Task["status"], statusMessage: string): void => {
    const entry = entries.get(task.taskId);
    if (!entry || isTerminal(entry.task)) return;
    const done = { ...entry.task, status, statusMessage, lastUpdatedAt: new Date().toISOString() };
    entries.set(task.taskId, { ...entry, task: done });
    // A status push is a courtesy; clients are required to poll anyway.
    void server
      .notification({ method: "notifications/tasks/status", params: done })
      .catch(() => undefined);
  };
  void work.result.then(
    () => finish("completed", "The game reported an outcome."),
    () => finish("failed", "The wait for the game failed."),
  );
  // After the time-to-live the task is forgotten; later lookups answer "Task not found".
  setTimeout(() => {
    work.cancel();
    entries.delete(task.taskId);
  }, TASK_TTL_MS).unref();
  return task;
};

export const registerTaskHandlers = (server: Server): void => {
  server.setRequestHandler("tasks/get", taskParams, ({ taskId }) => ({ ...find(taskId).task }));

  // Blocks until the task is finished, then answers with what the tool call itself would have.
  server.setRequestHandler("tasks/result", taskParams, async ({ taskId }) => ({
    ...(await find(taskId).work.result),
    _meta: { [RELATED_TASK_META_KEY]: { taskId } },
  }));

  server.setRequestHandler("tasks/cancel", taskParams, ({ taskId }) => {
    const entry = find(taskId);
    if (isTerminal(entry.task)) {
      throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Task is already finished");
    }
    const cancelled = {
      ...entry.task,
      status: "cancelled" as const,
      statusMessage: "Cancelled by the client.",
      lastUpdatedAt: new Date().toISOString(),
    };
    entries.set(taskId, { ...entry, task: cancelled });
    entry.work.cancel();
    return cancelled;
  });

  server.setRequestHandler("tasks/list", { params: z.object({}).optional() }, () => ({
    tasks: [...entries.values()].map((entry) => entry.task),
  }));
};
