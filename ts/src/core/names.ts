import { pyRepr } from "./text.ts";

// The one name form: persons, agent roles, and step names.
export const PERSON_NAME = { pattern: /^[a-z][a-z0-9-]{0,31}$/u, what: "a person's name" };
// The actor texts of lodge's own writes, and the whole actor text of an agent with no role, which a
// person's name must never equal.
const RESERVED_PERSONS: ReadonlySet<string> = new Set(["server", "lodge", "agent"]);
const RESERVED_ROLES: ReadonlySet<string> = new Set(["owner", "member", "lodge"]);
const QUOTED_LENGTH = 40;
export function quote(text: string): string {
  const points = Array.from(text);
  return pyRepr(
    points.length > QUOTED_LENGTH ? `${points.slice(0, QUOTED_LENGTH).join("")}...` : text,
  );
}
// Step names, roles, and persons are keys of plain objects downstream, so no Object.prototype name.
export function isKeyName(text: string): boolean {
  return PERSON_NAME.pattern.test(text) && !Object.hasOwn(Object.prototype, text);
}
export function isStepName(text: string): boolean {
  return isKeyName(text);
}
export function reservedPersonProblem(name: string): string | null {
  return RESERVED_PERSONS.has(name)
    ? `${name} is the name lodge writes its own acts under, so it cannot name a person`
    : null;
}
export function personNameProblem(name: string): string | null {
  if (!isKeyName(name)) return `malformed person ${quote(name)}`;
  return reservedPersonProblem(name);
}
export function isReservedRole(role: string): boolean {
  return RESERVED_ROLES.has(role);
}
export function agentRoleProblem(role: string): string | null {
  if (isReservedRole(role)) return `${quote(role)} is reserved, not an agent role`;
  return isKeyName(role) ? null : `malformed agent role ${quote(role)}`;
}
