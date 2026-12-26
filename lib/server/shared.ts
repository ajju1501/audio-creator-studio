/** One value per process. Next can load a module once for each route, which would give every route its own spending cap. */
export function shared<T>(name: string, make: () => T): T {
  const store = globalThis as unknown as Record<symbol, T | undefined>;
  return (store[Symbol.for(`audio-creator-studio.${name}`)] ??= make());
}
