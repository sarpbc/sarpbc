<script lang="ts">
import { shallowRef } from "vue";

interface ActiveCard {
  close: () => void;
  content: () => HTMLElement | undefined;
  dismiss: () => void;
}

interface Point {
  x: number;
  y: number;
}

const OPEN_DELAY_MS = 150;
const CLOSE_DELAY_MS = 100;
const WARM_WINDOW_MS = 300;
const GRACE_IDLE_MS = 150;

let activeCard: ActiveCard | null = null;
let warmTimer = 0;
const warm = shallowRef(false);

let exitPoint: Point | null = null;
let closeDeferred = false;
let pendingOpen: { open: () => void; trigger: HTMLElement } | null = null;
let graceTracking: AbortController | null = null;
let graceIdleTimer = 0;

const contains = (rect: DOMRect, { x, y }: Point) =>
  x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;

const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

const inTriangle = (point: Point, a: Point, b: Point, c: Point) => {
  const ab = cross(a, b, point);
  const bc = cross(b, c, point);
  const ca = cross(c, a, point);

  return (ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0);
};

const nearEdge = (rect: DOMRect, from: Point): [Point, Point] => {
  if (from.y <= rect.top) {
    return [
      { x: rect.left, y: rect.top },
      { x: rect.right, y: rect.top },
    ];
  }

  if (from.y >= rect.bottom) {
    return [
      { x: rect.left, y: rect.bottom },
      { x: rect.right, y: rect.bottom },
    ];
  }

  const x = from.x <= rect.left ? rect.left : rect.right;

  return [
    { x, y: rect.top },
    { x, y: rect.bottom },
  ];
};

const endGrace = (applyDeferred: boolean) => {
  graceTracking?.abort();
  graceTracking = null;
  clearTimeout(graceIdleTimer);
  exitPoint = null;

  const pending = pendingOpen?.trigger.matches(":hover") ? pendingOpen : null;
  const dismiss = closeDeferred && applyDeferred && !pending;
  closeDeferred = false;
  pendingOpen = null;

  if (dismiss) {
    activeCard?.dismiss();
  }

  pending?.open();
};

const restartGraceIdle = () => {
  clearTimeout(graceIdleTimer);
  graceIdleTimer = window.setTimeout(() => endGrace(true), GRACE_IDLE_MS);
};

const trackGrace = (event: PointerEvent) => {
  const rect = activeCard?.content()?.getBoundingClientRect();
  const point = { x: event.clientX, y: event.clientY };

  if (!exitPoint || !rect) {
    endGrace(true);

    return;
  }

  if (contains(rect, point)) {
    endGrace(false);

    return;
  }

  if (inTriangle(point, exitPoint, ...nearEdge(rect, exitPoint))) {
    restartGraceIdle();

    return;
  }

  endGrace(true);
};
</script>

<script setup lang="ts">
import { HoverCardContent, HoverCardPortal, HoverCardRoot, HoverCardTrigger } from "reka-ui";
import type { PointerDownOutsideEvent } from "reka-ui";
import { computed, useId, watch } from "vue";

const open = defineModel<boolean>("open", { default: false });

const contentId = useId();
const instant = shallowRef(false);
const trigger = shallowRef<HTMLElement>();
const triggerLine = shallowRef(0);

const reference = computed(() => {
  const element = trigger.value;
  const line = triggerLine.value;

  return element
    ? {
        contextElement: element,
        getBoundingClientRect: () =>
          element.getClientRects()[line] ?? element.getBoundingClientRect(),
      }
    : undefined;
});

const card: ActiveCard = {
  close: () => {
    instant.value = true;
    open.value = false;
  },
  content: () => document.querySelector<HTMLElement>(`#${CSS.escape(contentId)}`) ?? undefined,
  dismiss: () => {
    instant.value = false;
    open.value = false;
  },
};

const requestOpen = (value: boolean) => {
  const graceActive = exitPoint !== null && activeCard !== null;

  if (value && graceActive && activeCard !== card && trigger.value) {
    pendingOpen = { open: () => (open.value = true), trigger: trigger.value };

    return;
  }

  if (!value && graceActive && activeCard === card) {
    closeDeferred = true;

    return;
  }

  if (!value) {
    instant.value = false;
  }

  open.value = value;
};

const enterTrigger = (event: PointerEvent) => {
  if (!(event.currentTarget instanceof HTMLElement)) {
    return;
  }

  const lines = [...event.currentTarget.getClientRects()];
  const line = lines.findIndex((rect) => event.clientY >= rect.top && event.clientY <= rect.bottom);
  trigger.value = event.currentTarget;
  triggerLine.value = Math.max(line, 0);

  if (activeCard === card && exitPoint) {
    endGrace(false);
  }
};

const leaveTrigger = (event: PointerEvent) => {
  if (event.pointerType === "touch" || activeCard !== card || !open.value) {
    return;
  }

  exitPoint = { x: event.clientX, y: event.clientY };
  closeDeferred = false;
  graceTracking?.abort();
  graceTracking = new AbortController();
  document.addEventListener("pointermove", trackGrace, { signal: graceTracking.signal });
  restartGraceIdle();
};

watch(open, (isOpen) => {
  if (isOpen) {
    instant.value = warm.value;

    if (activeCard !== card) {
      if (exitPoint) {
        endGrace(false);
      }

      activeCard?.close();
    }

    clearTimeout(warmTimer);
    warm.value = true;
    activeCard = card;

    return;
  }

  if (activeCard === card) {
    if (exitPoint) {
      endGrace(false);
    }

    activeCard = null;
    warmTimer = window.setTimeout(() => {
      warm.value = false;
    }, WARM_WINDOW_MS);
  }
});

const keepOpenOnTrigger = (event: PointerDownOutsideEvent) => {
  const { target } = event.detail.originalEvent;

  if (target instanceof Node && trigger.value?.contains(target)) {
    event.preventDefault();
  }
};

const toggleOnTouch = (event: PointerEvent) => {
  if (event.pointerType === "touch") {
    open.value = !open.value;
  }
};
</script>

<template>
  <HoverCardRoot
    :open="open"
    :open-delay="warm ? 0 : OPEN_DELAY_MS"
    :close-delay="CLOSE_DELAY_MS"
    @update:open="requestOpen"
  >
    <HoverCardTrigger
      as-child
      @pointerenter="enterTrigger"
      @pointerleave="leaveTrigger"
      @pointerdown="
        enterTrigger($event);
        toggleOnTouch($event);
      "
    >
      <slot />
    </HoverCardTrigger>
    <HoverCardPortal>
      <HoverCardContent
        :id="contentId"
        :reference="reference"
        class="sb-hover-card"
        :data-instant="instant || undefined"
        :side-offset="8"
        :collision-padding="8"
        @pointer-down-outside="keepOpenOnTrigger"
      >
        <slot name="content" />
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>

<style>
/* Not scoped: Reka renders the content through a portal, which drops the scope attribute. */
@layer components {
  .sb-hover-card {
    z-index: 50;
    border-radius: var(--sb-radius-overlay);
    overflow: hidden;
    background: var(--sb-bg);
    box-shadow:
      inset 0 0 0 1px var(--sb-border),
      0 1px 3px rgb(0 0 0 / 0.1);
    transform-origin: var(--reka-hover-card-content-transform-origin);
  }

  .sb-hover-card[data-state="open"] {
    animation: sb-hover-card-in 140ms cubic-bezier(0.2, 0, 0, 1);
  }

  .sb-hover-card[data-state="closed"] {
    animation: sb-hover-card-out 100ms ease-in forwards;
  }

  .sb-hover-card[data-instant] {
    animation: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .sb-hover-card {
      animation: none !important;
    }
  }
}

@keyframes sb-hover-card-in {
  from {
    opacity: 0;
    scale: 0.96;
    filter: blur(2px);
  }
}

@keyframes sb-hover-card-out {
  to {
    opacity: 0;
    scale: 0.96;
    filter: blur(2px);
  }
}
</style>
