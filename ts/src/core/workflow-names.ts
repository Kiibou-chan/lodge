import { pyRepr } from "./text.ts";

export const WORKFLOW_NAME = /^[a-z][a-z0-9-]{0,31}$/u;
const RESERVED_ROLES: ReadonlySet<string> = new Set(["owner", "member", "lodge"]);
const QUOTED_LENGTH = 40;
export function quote(text: string): string {
  const points = Array.from(text);
  return pyRepr(
    points.length > QUOTED_LENGTH ? `${points.slice(0, QUOTED_LENGTH).join("")}...` : text,
  );
}
export function agentRoleProblem(role: string): string | null {
  if (RESERVED_ROLES.has(role)) return `${quote(role)} is reserved, not an agent role`;
  return WORKFLOW_NAME.test(role) ? null : `malformed agent role ${quote(role)}`;
}
