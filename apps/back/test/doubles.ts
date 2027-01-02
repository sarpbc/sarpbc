import { BETTER_AUTH } from "../src/auth/infrastructure/better-auth";

export const unconstructed = <T extends object>(type: abstract new (...args: never[]) => T) => {
  const instance: unknown = Reflect.construct(Object, [], type);

  if (!(instance instanceof type)) {
    throw new TypeError(`Cannot create an unconstructed ${type.name}`);
  }

  return instance;
};

export const present = <T>(value: T | null | undefined, what = "value") => {
  if (value === null || value === undefined) {
    throw new TypeError(`Expected ${what} to be present`);
  }

  return value;
};

export const SCRIPT_URL = ["javascript", "alert(1)"].join(":");

export const sessionAuth = (userIds: string[]) => ({
  provide: BETTER_AUTH,
  useValue: {
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        const id = /(?:^|;\s*)session=(?<id>[^;]+)/u.exec(headers.get("cookie") ?? "")?.groups?.id;

        return await Promise.resolve(
          id !== undefined && userIds.includes(id) ? { user: { email: `${id}@test`, id } } : null,
        );
      },
    },
  },
});
