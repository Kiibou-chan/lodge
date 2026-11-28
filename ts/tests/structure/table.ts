export const PACKAGES: ReadonlyMap<string, readonly string[]> = new Map([
  ["core", []],
  ["app", ["core"]],
  ["store", ["app", "core"]],
  ["git", ["app", "core"]],
  ["api", ["app", "core"]],
  ["cli", ["app", "core"]],
  ["hook", ["app", "core"]],
  ["runner", ["app", "core"]],
  ["main", ["core", "app", "store", "git", "api", "cli", "hook", "runner"]],
]);
export const CORE_NPM: readonly string[] = ["yaml", "@noble/hashes"];
export const MAX_LINES = 300;

export const STORE_NPM: readonly string[] = ["kysely"];
