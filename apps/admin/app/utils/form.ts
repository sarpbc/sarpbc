/** Turns empty strings into `undefined` so blank optional fields stay out of a request body. */
export const withoutBlank = <T extends object>(form: T) => {
  const result: Partial<T> = { ...form };

  for (const key in result) {
    if (result[key] === "") {
      result[key] = undefined;
    }
  }

  return result;
};
