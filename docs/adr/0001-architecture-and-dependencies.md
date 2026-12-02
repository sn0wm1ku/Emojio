# ADR 0001: Architecture and dependencies

- Status: Accepted
- Date: 2026-12-02

## Context

Emojio is a platform game delivered as an MCP App: an MCP server whose tool is linked to a
`ui://` HTML resource that the host renders in a sandboxed iframe. The sandbox denies network
loads by default, so the page has to be one self-contained HTML file.

## Decision

**One deployable unit, modular from the first commit.** A single package, `packages/emojio`,
divided by feature:

- `src/game/` is the model: a pure function `step(state, input)` over immutable state, plus the
  level data. It imports no SDK and no browser or Node API.
- `src/view/` is the browser adapter: it draws a state to a canvas and converts DOM events into
  game input. It is the only code that imports the MCP Apps browser SDK.
- `src/server/` is the MCP entry point: it reads the built page and registers one tool and one
  resource. It is the only code that imports the MCP server SDK.

**stdio transport only.** The server is a local tool. An HTTP transport would add a network
listener, two more dependencies and a security surface for no current need. Add one when the
game must be reachable from a remote host such as a claude.ai custom connector.

**The server runs TypeScript directly** using Node 24's built-in type stripping, so there is no
server build step and no `tsx`.

**Fixed 1/60 s timestep.** The view accumulates real time and steps the core a whole number of
times per frame, so physics and the test bot behave identically on every machine.

**All user-facing copy is DOM text**, not canvas drawing, so it is selectable, translatable and
readable by assistive technology. The canvas shows only the emoji world.

## Dependencies

Each entry gives the reason, the assessment, how it is monitored, and the exit.

| Dependency                                                      | Reason                                                                                          | Assessment                                                                                                                       | Monitoring                                              | Exit                                                                            |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `@modelcontextprotocol/server`                                  | Implements the MCP protocol and stdio transport; not something to hand-roll.                    | The official SDK from the protocol's maintainers.                                                                                | `pnpm audit` in `scripts/ci.sh`; release notes on bump. | Only `src/server/main.ts` imports it; replace that one file.                    |
| `@modelcontextprotocol/ext-apps`                                | The official MCP Apps SDK: links a tool to a UI resource and connects the page to its host.     | Official; version 2 peers on the version 2 base SDK.                                                                             | Same.                                                   | Imported only in `src/server/main.ts` and `src/view/main.ts`.                   |
| `zod`                                                           | The SDK's supported way to declare a validated tool input schema; a peer dependency of the SDK. | Widely used, no runtime dependencies.                                                                                            | Same.                                                   | One schema in `src/server/main.ts`; any Standard Schema library can replace it. |
| `@modelcontextprotocol/client` (dev)                            | Lets the end-to-end test talk real MCP to the server instead of mocking it.                     | Official SDK; test-only.                                                                                                         | Same.                                                   | Used only in `src/server/server.test.ts`.                                       |
| `vite`, `vite-plugin-singlefile` (dev)                          | Bundle the page and its script into one HTML file, which the host sandbox requires.             | Vite is the bundler the MCP Apps quickstart uses; the plugin is small and single-purpose.                                        | Same.                                                   | Any bundler that can inline a module into HTML; config is 12 lines.             |
| `typescript` (dev)                                              | Type checking with `strict` and `noUncheckedIndexedAccess`.                                     | The reference compiler.                                                                                                          | Same.                                                   | None needed; types are erasable.                                                |
| `prettier` (dev)                                                | The handbook requires Prettier with the shared config.                                          | Standard formatter.                                                                                                              | Same.                                                   | Formatting only; removable without code changes.                                |
| `eslint`, `typescript-eslint`, `eslint-plugin-functional` (dev) | The handbook requires immutability to be enforced by `eslint-plugin-functional`.                | The plugin's current release depends on a `deepmerge-ts` version with a High advisory (GHSA-ggr8-5vv4-36mx); see the note below. | Same.                                                   | Lint only; removable without code changes.                                      |
| `@types/node` (dev)                                             | Types for the Node APIs used by the server and tests.                                           | Types only.                                                                                                                      | Same.                                                   | None needed.                                                                    |

**`deepmerge-ts` override.** `eslint-plugin-functional` 10.0.1 pulls in `deepmerge-ts` below
8.0.0, which has a High advisory (stack exhaustion when merging recursive objects). `pnpm-workspace.yaml` overrides it to `^8.0.2`. Lint runs correctly with the override and
`pnpm audit` reports no advisories. Remove the override once the plugin depends on a patched version.

The test runner is Node's built-in `node:test`, so no test framework is installed.

## Consequences

- The game can be tested, and proven finishable, without a browser.
- A host that cannot launch a local stdio server cannot use Emojio until an HTTP transport is
  added.
- Running the server requires Node 24 or newer and the built page; `pnpm dev` builds it first.
