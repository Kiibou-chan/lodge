const KEY = "lodge.places";

interface Places {
  // The address the person was at last, in any scope.
  readonly last?: string;
  // The address she was at last in each scope.
  readonly byScope?: Readonly<Record<string, string>>;
}
function stored(): Places {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return parsed !== null && typeof parsed === "object" ? (parsed as Places) : {};
  } catch {
    return {};
  }
}

// Where the person was, kept beyond the browser tab: a restart of the server or a new tab opens
// where she left, and a project opens at the place she left it at.
export function notePlace(scope: string, address: string): void {
  const places = stored();
  localStorage.setItem(
    KEY,
    JSON.stringify({ last: address, byScope: { ...places.byScope, [scope]: address } }),
  );
}
export const lastPlace = (): string | undefined => stored().last;
export const lastPlaceIn = (scope: string): string | undefined => stored().byScope?.[scope];
