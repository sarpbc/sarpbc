/** Copies onto `target` every field of `patch` that is not `undefined`. */
export const assignDefined = <T extends object>(
  target: T,
  patch: { [K in keyof T]?: T[K] | undefined },
) => {
  Object.assign(
    target,
    Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)),
  );
};
