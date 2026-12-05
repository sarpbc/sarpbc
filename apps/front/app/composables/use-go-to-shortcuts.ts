import { onKeyStroke } from "@vueuse/core";

const LEADER = "s";
const SEQUENCE_WINDOW_MS = 1000;

const TARGETS = new Map([
  ["g", "/game"],
  ["m", "/matches"],
  ["n", "/"],
  ["r", "/results"],
  ["t", "/tournaments"],
]);

/** True when a key press belongs to a text field rather than to the page. */
export const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

/** Go-to shortcuts: press S, then G (games), T (tournaments), N (news), M (matches) or R (results) within a second. */
export const useGoToShortcuts = function useGoToShortcuts() {
  const localePath = useLocalePath();
  let armedAt: number | null = null;

  onKeyStroke((event) => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.repeat ||
      isTypingTarget(event.target)
    ) {
      armedAt = null;

      return;
    }

    const key = event.key.toLowerCase();
    const armed = armedAt !== null && event.timeStamp - armedAt <= SEQUENCE_WINDOW_MS;
    const target = armed ? TARGETS.get(key) : undefined;

    if (target !== undefined) {
      event.preventDefault();
      armedAt = null;
      void navigateTo(localePath(target));

      return;
    }

    armedAt = key === LEADER ? event.timeStamp : null;
  });
};
