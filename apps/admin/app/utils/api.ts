export const unwrap = async <T, K extends keyof T>(request: Promise<T>, key: K) => {
  const response = await request;

  return response[key];
};
