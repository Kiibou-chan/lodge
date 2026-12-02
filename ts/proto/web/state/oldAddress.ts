import { ALL, baseOf } from "./scope.ts";

// The places whose address named the project a second time.
const REPEATED = new Set(["chat", "records", "board", "log"]);

// The address that an address of the earlier form has now. The earlier form started with the
// scope, `all` or a project's name, and inside a project named it again after the place.
export function renewed(address: string): string {
  const [, scope = "", place = "waiting", ...rest] = address.split("/");
  if (scope === ALL) return `/${[place, ...rest].join("/")}`;
  const kept = REPEATED.has(place) && rest[0] === scope ? rest.slice(1) : rest;
  return `${baseOf(decodeURIComponent(scope))}/${[place, ...kept].join("/")}`;
}
