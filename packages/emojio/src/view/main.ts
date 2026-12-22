// Browser entry point: a thin shell that turns DOM events into game input, steps the pure
// game core at a fixed rate, and shows the result. No game rules live here.
import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from "@modelcontextprotocol/ext-apps";
import {
  DT,
  gameEvent,
  initialState,
  step,
  type GameEvent as GameOutcome,
  type Input,
  type State,
} from "../game/game.ts";
import { none, some, type Option } from "../fp.ts";
import { gameIdIn } from "../game-id.ts";
import { STAGES } from "../game/levels.ts";
import { draw, HEIGHT, WIDTH } from "./render.ts";
import { chatLine } from "./report.ts";

const LEFT = ["ArrowLeft", "KeyA"];
const RIGHT = ["ArrowRight", "KeyD"];
const JUMP = ["Space", "ArrowUp", "KeyW", "KeyZ"];
const START = ["Enter", ...JUMP];
const GAME_KEYS = [...LEFT, ...RIGHT, ...START];

type GameEvent =
  | { readonly type: "down"; readonly code: string }
  | { readonly type: "up"; readonly code: string }
  | { readonly type: "release-all" }
  | { readonly type: "stage"; readonly stage: number }
  | { readonly type: "stop" };

type Loop = {
  readonly state: State;
  readonly held: ReadonlySet<string>;
  readonly pressed: ReadonlySet<string>;
  readonly spare: number;
  readonly last: number;
};

const need = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`the page is missing ${selector}`);
  return element;
};

const canvas = need<HTMLCanvasElement>("#world");
const hud = need<HTMLElement>("#hud");
const overlay = need<HTMLElement>("#overlay");
const message = need<HTMLElement>("#message");
const bubble = need<HTMLElement>("#bubble");
const stage = need<HTMLElement>(".game__stage");
const pad = need<HTMLElement>(".game__pad");
const done = need<HTMLElement>("#done");
const startButton = need<HTMLButtonElement>("#start");
const context = canvas.getContext("2d");
if (!context) throw new Error("this browser has no 2D canvas");

// The one mutable cell in the app: DOM callbacks push events, the frame loop drains them.
const inbox: GameEvent[] = [];
const send = (event: GameEvent): void => void inbox.push(event);

const any = (codes: ReadonlySet<string>, wanted: readonly string[]): boolean =>
  wanted.some((code) => codes.has(code));

const toInput = (held: ReadonlySet<string>, pressed: ReadonlySet<string>): Input => ({
  left: any(held, LEFT),
  right: any(held, RIGHT),
  jump: any(held, JUMP),
  jumpPressed: any(pressed, JUMP),
  start: any(pressed, START),
});

const applyHeld = (held: ReadonlySet<string>, event: GameEvent): ReadonlySet<string> =>
  event.type === "down"
    ? new Set([...held, event.code])
    : event.type === "up"
      ? new Set([...held].filter((code) => code !== event.code))
      : event.type === "release-all"
        ? new Set()
        : held;

const clampStage = (stage: number): number =>
  Number.isInteger(stage) ? Math.min(Math.max(stage, 1), STAGES.length) - 1 : 0;

// The screen shows symbols and numbers only: coins, lives, stage.
const hudText = (s: State): string =>
  `🪙 ${s.coins}  ❤️ ${s.lives}  🏁 ${s.stage + 1}/${STAGES.length}`;

// [icon on the button, its accessible name, status for screen readers]. Sighted players get
// the words from the model in the chat, not from the game screen.
const overlayText = (s: State): readonly [string, string, string] =>
  s.phase === "title"
    ? ["▶", "Start", "Ready"]
    : s.phase === "over"
      ? ["↻", "Try again", "Game over"]
      : ["↻", "Play again", "All stages cleared"];

const setText = (element: HTMLElement, text: string): void => {
  if (element.textContent !== text) element.replaceChildren(text);
};

// The hazard flicker is decoration, so it holds still when the user asks for reduced motion.
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

const show = (ctx: CanvasRenderingContext2D, s: State, now: number): void => {
  draw(ctx, s, calm.matches ? 0 : now);
  setText(hud, hudText(s));
  const waiting = s.phase === "title" || s.phase === "over" || s.phase === "won";
  if (waiting) {
    const [icon, label, status] = overlayText(s);
    setText(startButton, icon);
    startButton.setAttribute("aria-label", label);
    setText(message, status);
  }
  overlay.toggleAttribute("hidden", !waiting);
};

// Outside an MCP host (a plain browser tab) connect() never resolves and the game still runs.
const app = new App({ name: "Emojio", version: "0.1.0" });

// Which game this view is: the id play-emojio issued, read from its result. Empty until then.
const session = { game: "" };

// The fallback: drafts a short line in the user's message box for them to send.
const draft = (event: GameOutcome): void => {
  const warn = (cause: unknown): void => console.warn("Emojio could not reach the chat", cause);
  app
    .sendMessage({ role: "user", content: [{ type: "text", text: chatLine(event) }] })
    .then((result) => {
      if (result.isError) warn("the host rejected the message");
    }, warn);
};

// Reports a game event to the server, where a waiting model receives it as a tool result.
// If nothing was waiting, or the server cannot be reached, it falls back to the chat draft.
// Failure here is never fatal to the game.
const report = (event: GameOutcome): void => {
  // The words on screen were about the game that just ended; the model's reaction replaces them.
  bubble.toggleAttribute("hidden", true);
  if (session.game === "") return draft(event);
  const args = { game: session.game, event: { ...event } };
  app.callServerTool({ name: "report-emojio-event", arguments: args }).then(
    (result) => {
      const [first] = result.content;
      const delivered = first?.type === "text" && first.text === "delivered";
      if (!delivered) draft(event);
    },
    () => draft(event),
  );
};

// The view never closes on its own: it closes when the model says so (the end-emojio tool,
// received through the long-poll below). Then the game stops, the game screen and every button
// are removed, and the model's last line is left in their place. It also asks the host to
// unmount it; a host may decline (Claude Desktop does), which is why the view clears itself.
const FINISHED = "is-finished";

const leave = (lastLine: Option<string>): void => {
  send({ type: "stop" });
  document.body.classList.add(FINISHED);
  [hud, stage, pad].forEach((element) => element.toggleAttribute("hidden", true));
  setText(done, lastLine.some ? `🏆 ${lastLine.value}` : "🏆");
  done.toggleAttribute("hidden", false);
  app
    .requestTeardown()
    .catch((cause: unknown) => console.warn("Emojio could not ask to close", cause));
};

const isFinished = (): boolean => document.body.classList.contains(FINISHED);

const frame =
  (ctx: CanvasRenderingContext2D, loop: Loop) =>
  (now: number): void => {
    const events = inbox.splice(0);
    if (events.some((event) => event.type === "stop")) return;
    const held = events.reduce(applyHeld, loop.held);
    const pressed = new Set([
      ...loop.pressed,
      ...events.flatMap((event) => (event.type === "down" ? [event.code] : [])),
    ]);
    const requested = events.flatMap((event) => (event.type === "stage" ? [event.stage] : []));
    const base = requested.length > 0 ? initialState(requested.at(-1) ?? 0) : loop.state;
    // Cap the catch-up so a background tab does not fast-forward the game.
    const budget = Math.min(loop.spare + (now - loop.last) / 1000, 0.1);
    const steps = Math.floor(budget / DT);
    const state = Array.from({ length: steps }).reduce<State>(
      (s, _, n) => step(s, toInput(held, n === 0 ? pressed : new Set())),
      base,
    );
    show(ctx, state, now);
    const event = gameEvent(base, state);
    if (event.some) report(event.value);
    requestAnimationFrame(
      frame(ctx, {
        state,
        held,
        pressed: steps === 0 ? pressed : new Set(),
        spare: budget - steps * DT,
        last: now,
      }),
    );
  };

// Sharp emoji on high-density screens: more backing pixels, same drawing coordinates.
const scale = window.devicePixelRatio || 1;
canvas.setAttribute("width", String(WIDTH * scale));
canvas.setAttribute("height", String(HEIGHT * scale));
context.scale(scale, scale);

window.addEventListener("keydown", (event) => {
  if (!GAME_KEYS.includes(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  if (!event.repeat) send({ type: "down", code: event.code });
});
window.addEventListener("keyup", (event) => send({ type: "up", code: event.code }));
window.addEventListener("blur", () => send({ type: "release-all" }));

startButton.addEventListener("click", () => {
  send({ type: "down", code: "Enter" });
  send({ type: "up", code: "Enter" });
  canvas.focus();
});

document.querySelectorAll<HTMLButtonElement>("[data-code]").forEach((button) => {
  const code = button.dataset["code"] ?? "";
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    send({ type: "down", code });
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach((type) =>
    button.addEventListener(type, () => send({ type: "up", code })),
  );
});

app.ontoolinput = (params) =>
  send({ type: "stage", stage: clampStage(Number(params.arguments?.["stage"] ?? 1)) });
app.onteardown = () => {
  send({ type: "stop" });
  return {};
};
// The model's words arrive through a long-poll: the view asks the server for words newer than
// the ones it shows, the server answers when there are some (or after a pause with none), and
// the view asks again. `seen` is the id of the words on screen.
const RETRY_MS = 5000;

// A message from the model: words for the bubble, and whether to close the game.
type FromModel = {
  readonly id: string;
  readonly say: Option<string>;
  readonly close: boolean;
};

const fromModel = (raw: string): Option<FromModel> => {
  const data: unknown = JSON.parse(raw);
  if (typeof data !== "object" || data === null) return none;
  if (!("id" in data) || typeof data.id !== "string") return none;
  return some({
    id: data.id,
    say: "say" in data && typeof data.say === "string" ? some(data.say) : none,
    close: "close" in data && data.close === true,
  });
};

const listen = (seen: string): void => {
  app
    .callServerTool({ name: "next-emojio-speech", arguments: { game: session.game, seen } })
    .then((result) => {
      const [first] = result.content;
      return first?.type === "text" ? fromModel(first.text) : none;
    })
    .then(
      (next) => {
        if (next.some && next.value.close) {
          leave(next.value.say);
        } else if (next.some && next.value.say.some) {
          // Shown as text, never as HTML.
          setText(bubble, next.value.say.value);
          bubble.toggleAttribute("hidden", false);
        }
        // A finished game stops listening, so the view makes no more calls.
        if (!isFinished()) listen(next.some ? next.value.id : seen);
      },
      () => void (isFinished() || setTimeout(() => listen(seen), RETRY_MS)),
    );
};

// Listening starts once the view knows which game it is.
app.ontoolresult = (result) => {
  const game = gameIdIn(
    result.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n"),
  );
  if (!game.some || session.game !== "") return;
  session.game = game.value;
  listen("");
};

// The page takes the host's theme, style tokens and fonts, at connect and when they change.
const adopt = (host: Partial<McpUiHostContext>): void => {
  if (host.theme) applyDocumentTheme(host.theme);
  if (host.styles?.variables) applyHostStyleVariables(host.styles.variables);
  if (host.styles?.css?.fonts) applyHostFonts(host.styles.css.fonts);
};
app.onhostcontextchanged = adopt;

app.connect().then(
  () => adopt(app.getHostContext() ?? {}),
  (cause: unknown) => console.error("Emojio could not reach its host", cause),
);

requestAnimationFrame((now) =>
  frame(context, {
    state: initialState(0),
    held: new Set(),
    pressed: new Set(),
    spare: 0,
    last: now,
  })(now),
);
