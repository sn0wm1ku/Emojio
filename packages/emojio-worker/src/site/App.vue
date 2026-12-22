<script setup lang="ts">
// The home page. It is laid out like the game: it opens under Sunny Meadow's sky, and scrolls
// down into the Lava Cave.
import { onBeforeUnmount, onMounted, ref } from "vue";
import {
  CONTACT_EMAIL,
  EXAMPLE_PROMPTS,
  REPOSITORY_URL,
} from "../../../emojio/src/site-content.ts";
import welcome from "../../../../docs/images/01-welcome.png";
import meadow from "../../../../docs/images/02-sunny-meadow.png";
import cave from "../../../../docs/images/03-lava-cave.png";
import tip from "../../../../docs/images/04-game-over-tip.png";
import ShotCarousel, { type Shot } from "./ShotCarousel.vue";

const address = `${window.location.origin}/mcp`;

const shots: readonly Shot[] = [
  {
    src: welcome,
    alt: "The game's title screen, with the model's welcome and the controls in a speech bubble.",
    title: "The model says hello",
    caption: "It welcomes you and explains the controls inside the game, in your language.",
  },
  {
    src: meadow,
    alt: "The athlete running through Sunny Meadow past a gift box, coins, a snail and a burning cactus.",
    title: "Stage 1, Sunny Meadow",
    caption: "Run, jump, bump the gift boxes and squash the snails.",
  },
  {
    src: cave,
    alt: "The athlete running along purple platforms over a row of flames in Lava Cave.",
    title: "Stage 2, Lava Cave",
    caption: "Platforms over lava, with a ghost you have to walk under.",
  },
  {
    src: tip,
    alt: "A game over screen in Lava Cave, with the model's encouragement and a tip in a speech bubble.",
    title: "You lose, the model helps",
    caption: "The game reports the game over. The model answers with a tip for that stage.",
  },
];

// The exchange, in the order it happens. Nothing in it is typed by the player.
const exchange: readonly { readonly from: "model" | "game"; readonly text: string }[] = [
  {
    from: "model",
    text: "Welcome to Emojio! Arrow keys to move, Space to jump. Press ▶ when you're ready.",
  },
  { from: "game", text: "Game over on stage 2, Lava Cave. 7 coins banked." },
  { from: "model", text: "So close! Stay small and walk under the 👻, then try again with ↻." },
  { from: "game", text: "All clear. 19 coins, 3 lives left." },
  { from: "model", text: "A perfect run: 19 coins and all 3 lives. Thanks for playing!" },
];

// Enough flames to cross the widest screen; the row clips the rest.
const FLAMES = 120;

// The flames burn larger near the pointer, like icons in a dock. The page only reports where
// the pointer is: `at` in flame widths from the row's left edge, and `near` from 1 (level with
// the row) down to 0 (REACH_PX above or below it). The stylesheet turns those into a size.
const REACH_PX = 200;
const lava = ref<HTMLElement | null>(null);
const pointer = ref({ at: 0, near: 0 });

const follow = (event: PointerEvent): void => {
  const flame = lava.value?.querySelector<HTMLElement>("span")?.offsetWidth ?? 0;
  if (!lava.value || flame === 0) return;
  const box = lava.value.getBoundingClientRect();
  const away = Math.max(0, box.top - event.clientY, event.clientY - box.bottom);
  pointer.value = {
    at: (event.clientX - box.left) / flame,
    near: Math.max(0, 1 - away / REACH_PX),
  };
};
const settle = (): void => void (pointer.value = { ...pointer.value, near: 0 });

onMounted(() => {
  window.addEventListener("pointermove", follow, { passive: true });
  document.documentElement.addEventListener("pointerleave", settle);
});
onBeforeUnmount(() => {
  window.removeEventListener("pointermove", follow);
  document.documentElement.removeEventListener("pointerleave", settle);
});

const copied = ref(false);
const copy = async (): Promise<void> => {
  await navigator.clipboard.writeText(address);
  copied.value = true;
  setTimeout(() => (copied.value = false), 2000);
};
</script>

<template>
  <header class="sky">
    <div class="wrap sky__inner">
      <h1 class="sky__title">Emojio</h1>
      <p class="sky__lede">An emoji platform game where the AI model is the host.</p>
      <p class="bubble bubble--hero">
        Welcome to Emojio! 🎮 Move with ← →, jump with Space. Bump the 🎁 boxes, grab the 🧸, dodge
        anything on fire, and reach the 🏁.
      </p>
      <p class="sky__note">
        That line is not part of the game. The model wrote it, and the game showed it.
      </p>
      <p class="sky__actions">
        <a class="button" href="#connect">Connect it to your AI host</a>
        <a class="link" :href="REPOSITORY_URL">Read the source on GitHub</a>
      </p>
    </div>
    <div class="scene" aria-hidden="true">
      <span class="scene__item scene__item--tree">🌳</span>
      <span class="scene__item scene__item--gift">🎁</span>
      <span class="scene__item scene__item--snail">🐌</span>
      <span class="scene__item scene__item--cactus">🌵</span>
      <span class="scene__item scene__item--flag">🏁</span>
      <span class="scene__runner">🏃‍♀️</span>
    </div>
    <div class="tiles tiles--meadow" aria-hidden="true"></div>
  </header>

  <main>
    <section class="band" aria-labelledby="see">
      <div class="wrap">
        <h2 id="see">See it in play</h2>
        <p class="band__intro">
          Emojio is an MCP App: a server whose tool opens a playable game inside your chat. The game
          screen has no words of its own, so everything you read in it comes from the model.
        </p>
        <ShotCarousel :shots="shots" />
        <p class="band__small">
          The speech-bubble text in these images is sample text of the kind the model writes.
        </p>
      </div>
    </section>

    <section class="band band--tint" aria-labelledby="talk">
      <div class="wrap talk">
        <div>
          <h2 id="talk">The game and the model talk to each other</h2>
          <p>The model speaks into the game. The game reports back what happened. You only play.</p>
          <p>
            When you run out of lives, the model hears about it and cheers you on with a tip for
            that stage. When you clear both stages, it congratulates you and closes the game.
          </p>
        </div>
        <ol class="exchange">
          <li
            v-for="line in exchange"
            :key="line.text"
            class="exchange__line"
            :class="`exchange__line--${line.from}`"
          >
            <span class="exchange__who">{{ line.from === "model" ? "Model" : "Game" }}</span>
            <span :class="line.from === 'model' ? 'bubble' : 'report'">{{ line.text }}</span>
          </li>
        </ol>
      </div>
    </section>

    <section id="connect" class="band" aria-labelledby="connect-title">
      <div class="wrap">
        <h2 id="connect-title">Connect it</h2>
        <ol class="steps">
          <li>
            <p>
              Add this address as a custom connector in an MCP host that supports MCP Apps, such as
              Claude. It needs no sign-in.
            </p>
            <p class="address">
              <code class="address__value">{{ address }}</code>
              <button class="address__copy" type="button" @click="copy">
                {{ copied ? "Copied" : "Copy address" }}
              </button>
            </p>
          </li>
          <li>
            <p>Start a new chat and switch the connector on.</p>
          </li>
          <li>
            <p>Say one of these:</p>
            <ul class="prompts">
              <li v-for="prompt in EXAMPLE_PROMPTS" :key="prompt" class="prompts__item">
                {{ prompt }}
              </li>
            </ul>
          </li>
        </ol>
      </div>
    </section>

    <div class="tiles tiles--cave" aria-hidden="true"></div>
    <section class="cave" aria-labelledby="play">
      <div class="wrap cave__grid">
        <div>
          <h2 id="play">How to play</h2>
          <ul class="plain">
            <li>Move with <kbd>←</kbd> <kbd>→</kbd>, or <kbd>A</kbd> and <kbd>D</kbd>.</li>
            <li>Jump with <kbd>Space</kbd>. Hold it to jump higher.</li>
            <li>Run right and reach the 🏁. Land on critters to squash them.</li>
            <li>
              Bump 🎁 boxes from below for a coin or a 🧸. A teddy makes you big, and being big
              saves you from one hit.
            </li>
            <li>Anything burning or glowing red hurts. So does a pit. You have 3 lives.</li>
          </ul>
        </div>
        <div>
          <h2>If something goes wrong</h2>
          <ul class="plain">
            <li>
              <strong>The game does not appear.</strong> Your host must support MCP Apps. Switch the
              connector on for the conversation and ask again in a new chat.
            </li>
            <li>
              <strong>The keys do nothing.</strong> Click the game once so it has keyboard focus.
            </li>
            <li>
              <strong>The model stays silent after the game ends.</strong> A short line appears in
              your message box instead. Press Send.
            </li>
          </ul>
          <p>
            Questions and bug reports:
            <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>, or
            <a :href="`${REPOSITORY_URL}/issues`">open an issue on GitHub</a>.
          </p>
        </div>
      </div>
      <div
        ref="lava"
        class="lava"
        aria-hidden="true"
        :style="{ '--at': pointer.at, '--near': pointer.near }"
      >
        <span v-for="n in FLAMES" :key="n" :style="{ '--i': n - 1 }">🔥</span>
      </div>
    </section>
  </main>

  <footer class="foot">
    <div class="wrap foot__inner">
      <p>Emojio is a free, open-source demonstration under the MIT licence. No uptime promise.</p>
      <nav class="foot__links" aria-label="Site">
        <a :href="REPOSITORY_URL">Source on GitHub</a>
        <a href="/privacy">Privacy policy</a>
        <a :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>
      </nav>
    </div>
  </footer>
</template>
