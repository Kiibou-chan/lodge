import { PERSON_NAME } from "./project-name.ts";
import { pyRepr } from "./text.ts";

const WORKFLOW_NAME = /^[a-z][a-z0-9-]{0,31}$/u;
const RESERVED_ROLES: ReadonlySet<string> = new Set(["owner", "member", "lodge"]);
const QUOTED_LENGTH = 40;
export function quote(text: string): string {
  const points = Array.from(text);
  return pyRepr(
    points.length > QUOTED_LENGTH ? `${points.slice(0, QUOTED_LENGTH).join("")}...` : text,
  );
}
// Step names, roles, and persons are keys of plain objects downstream, so no Object.prototype name.
function isKeyName(text: string, pattern: RegExp): boolean {
  return pattern.test(text) && !Object.hasOwn(Object.prototype, text);
}
export function isStepName(text: string): boolean {
  return isKeyName(text, WORKFLOW_NAME);
}
export function isPersonName(text: string): boolean {
  return isKeyName(text, PERSON_NAME.pattern);
}
export function agentRoleProblem(role: string): string | null {
  if (RESERVED_ROLES.has(role)) return `${quote(role)} is reserved, not an agent role`;
  return isKeyName(role, WORKFLOW_NAME) ? null : `malformed agent role ${quote(role)}`;
}
