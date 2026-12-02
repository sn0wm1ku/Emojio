<script setup lang="ts">
// A carousel of screenshots. The track is a native horizontal scroller with scroll snapping,
// so swiping, trackpads and the keyboard work without help; the buttons and dots drive it.
import { ref } from "vue";

export type Shot = {
  readonly src: string;
  readonly alt: string;
  readonly title: string;
  readonly caption: string;
};

const props = defineProps<{ shots: readonly Shot[] }>();

const track = ref<HTMLElement | null>(null);
const current = ref(0);

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

const show = (index: number): void => {
  const el = track.value;
  if (!el) return;
  const next = Math.min(Math.max(index, 0), props.shots.length - 1);
  el.scrollTo({ left: next * el.clientWidth, behavior: calm.matches ? "auto" : "smooth" });
};

const onScroll = (): void => {
  const el = track.value;
  if (el) current.value = Math.round(el.scrollLeft / el.clientWidth);
};

const onKey = (event: KeyboardEvent): void => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  show(current.value + (event.key === "ArrowRight" ? 1 : -1));
};
</script>

<template>
  <div class="carousel" role="group" aria-roledescription="carousel" aria-label="Emojio in play">
    <ul
      ref="track"
      class="carousel__track"
      tabindex="0"
      aria-label="Screenshots. Use the left and right arrow keys."
      @scroll.passive="onScroll"
      @keydown="onKey"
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
        @click="show(current - 1)"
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
            @click="show(index)"
          ></button>
        </li>
      </ol>
      <button
        class="carousel__step"
        type="button"
        aria-label="Next screenshot"
        :disabled="current === shots.length - 1"
        @click="show(current + 1)"
      >
        ▶
      </button>
    </div>
  </div>
</template>
