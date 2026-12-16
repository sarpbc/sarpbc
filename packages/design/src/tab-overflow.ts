import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

/** Keeps the active tab of a scrolling tab list in view and reports which edges hide more tabs. */
export const useTabOverflow = (
  listElement: () => HTMLElement | null | undefined,
  activeTab: () => string | undefined,
) => {
  const overflowStart = ref(false);
  const overflowEnd = ref(false);

  const measureOverflow = () => {
    const element = listElement();

    if (!element) {
      return;
    }

    const scrolled = Math.abs(element.scrollLeft);

    overflowStart.value = scrolled > 1;
    overflowEnd.value = scrolled + element.clientWidth < element.scrollWidth - 1;
  };

  const revealActive = () => {
    const element = listElement();
    const active = element?.querySelector<HTMLElement>('[data-state="active"]');

    if (!element || !active) {
      return;
    }

    const offset = active.getBoundingClientRect().left - element.getBoundingClientRect().left;

    element.scrollLeft += offset - (element.clientWidth - active.offsetWidth) / 2;
  };

  let resizeObserver: ResizeObserver | null = null;

  onMounted(() => {
    revealActive();
    measureOverflow();

    const element = listElement();

    if (element) {
      resizeObserver = new ResizeObserver(measureOverflow);
      resizeObserver.observe(element);
    }
  });

  onBeforeUnmount(() => resizeObserver?.disconnect());

  watch(activeTab, async () => {
    await nextTick();
    revealActive();
  });

  return { measureOverflow, overflowEnd, overflowStart };
};
