export const PERSON_NAME = { pattern: /^[a-z][a-z0-9-]{0,31}$/u, what: "a person's name" };
// The actor texts of lodge's own writes, which a person's name must never equal.
const RESERVED = new Set(["server", "lodge"]);
export function reservedPersonProblem(name: string): string | null {
  return RESERVED.has(name)
    ? `${name} is the name lodge writes its own acts under, so it cannot name a person`
    : null;
}
