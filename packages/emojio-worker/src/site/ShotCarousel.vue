<script setup lang="ts">
// A carousel of screenshots. The track is a native horizontal scroller with scroll snapping,
// so swiping, trackpads and the keyboard work without help; the buttons and dots drive it.
//
// It also moves on when left idle, with the usual courtesies: it waits while the pointer or
// the keyboard focus is on it and while the tab is hidden, anything the visitor does restarts
// the idle clock, it can be paused, and it stays off when the visitor asked for reduced motion.
import { onBeforeUnmount, onMounted, ref } from "vue";

export type Shot = {
  readonly src: string;
  readonly alt: string;
  readonly title: string;
  readonly caption: string;
};

const props = defineProps<{ shots: readonly Shot[] }>();

// How long the carousel sits idle before showing the next screenshot.
const IDLE_MS = 8000;
const CHECK_MS = 500;

const track = ref<HTMLElement | null>(null);
const current = ref(0);

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const playing = ref(!calm.matches);
// True while the pointer or the keyboard focus is on the carousel.
const attended = ref(false);

const show = (index: number): void => {
  const el = track.value;
  if (!el) return;
  const next = Math.min(Math.max(index, 0), props.shots.length - 1);
  el.scrollTo({ left: next * el.clientWidth, behavior: calm.matches ? "auto" : "smooth" });
};

// When the carousel last moved or was touched. The idle clock counts from here.
const lastActivity = ref(Date.now());
const touch = (): void => void (lastActivity.value = Date.now());

// The visitor chose a slide themselves: show it, and give them a full idle period on it.
const choose = (index: number): void => {
  touch();
  show(index);
};

const onScroll = (): void => {
  const el = track.value;
  if (el) current.value = Math.round(el.scrollLeft / el.clientWidth);
};

const onKey = (event: KeyboardEvent): void => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  choose(current.value + (event.key === "ArrowRight" ? 1 : -1));
};

const advanceWhenIdle = (): void => {
  // Being looked at, pointed at or hidden all count as "not idle".
  if (!playing.value || attended.value || document.hidden) return touch();
  if (Date.now() - lastActivity.value < IDLE_MS) return;
  touch();
  show((current.value + 1) % props.shots.length);
};

const timer = ref(0);
onMounted(() => (timer.value = window.setInterval(advanceWhenIdle, CHECK_MS)));
onBeforeUnmount(() => window.clearInterval(timer.value));
</script>

<template>
  <div
    class="carousel"
    role="group"
    aria-roledescription="carousel"
    aria-label="Emojio in play"
    @pointerenter="attended = true"
    @pointerleave="attended = false"
    @focusin="attended = true"
    @focusout="attended = false"
  >
    <ul
      ref="track"
      class="carousel__track"
      tabindex="0"
      aria-label="Screenshots. Use the left and right arrow keys."
      :aria-live="playing ? 'off' : 'polite'"
      @scroll.passive="onScroll"
      @keydown="onKey"
      @pointerdown="touch"
      @wheel.passive="touch"
      @touchstart.passive="touch"
    >
      <li
        v-for="(shot, index) in shots"
        :key="shot.src"
        class="carousel__slide"
        role="group"
        aria-roledescription="slide"
        :aria-label="`${index + 1} of ${shots.length}: ${shot.title}`"
      >
        <figure class="carousel__figure">
          <img
            class="carousel__image"
            :src="shot.src"
            :alt="shot.alt"
            width="1370"
            height="896"
            :loading="index === 0 ? 'eager' : 'lazy'"
            decoding="async"
          />
          <figcaption class="carousel__caption">
            <strong>{{ shot.title }}</strong>
            <span>{{ shot.caption }}</span>
          </figcaption>
        </figure>
      </li>
    </ul>

    <div class="carousel__controls">
      <button
        class="carousel__step"
        type="button"
        aria-label="Previous screenshot"
        :disabled="current === 0"
        @click="choose(current - 1)"
      >
        ◀
      </button>
      <ol class="carousel__dots">
        <li v-for="(shot, index) in shots" :key="shot.src">
          <button
            class="carousel__dot"
            type="button"
            :aria-label="`Show screenshot ${index + 1}: ${shot.title}`"
            :aria-current="index === current ? 'true' : undefined"
            @click="choose(index)"
          ></button>
        </li>
      </ol>
      <button
        class="carousel__step"
        type="button"
        aria-label="Next screenshot"
        :disabled="current === shots.length - 1"
        @click="choose(current + 1)"
      >
        ▶
      </button>
      <button class="carousel__toggle" type="button" @click="playing = !playing">
        {{ playing ? "Pause slideshow" : "Play slideshow" }}
      </button>
    </div>
  </div>
</template>
