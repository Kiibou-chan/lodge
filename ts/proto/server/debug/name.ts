export function debugProject(name: unknown): string {
  if (typeof name !== "string" || !/^[A-Za-z0-9_-]+$/u.test(name))
    throw new Error("Give the name of an existing project.");
  return name;
}

export function debugRules(name: unknown): string {
  if (typeof name !== "string" || !/^[a-z0-9]+$/u.test(name))
    throw new Error("Give the number of an existing instruction.");
  return name;
}
