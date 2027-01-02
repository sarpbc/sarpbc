import type { Abstract, FactoryProvider, InjectionToken, Type } from "@nestjs/common";

type Token<T> = Type<T> | Abstract<T> | symbol;

export type Tokens<A extends unknown[]> = { [K in keyof A]: Token<A[K]> };

export const construct = <T, A extends unknown[]>(
  Class: new (...args: A) => T,
  inject: Tokens<A>,
) =>
  ({
    // SAFETY: optional constructor parameters are left out of the tuple, never passed as undefined.
    inject: inject as InjectionToken[],
    provide: Class,
    useFactory: (...args: A) => new Class(...args),
  }) satisfies FactoryProvider<T>;
