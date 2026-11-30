import { type Signal, signal } from "@preact/signals";

const KEY = "lodge.remembered";

// What the person left open, chosen, or half written, by a name saying where. It lasts as long as
// the browser tab, so a place looks as she left it after going elsewhere, and after a reload.
const cells = new Map<string, Signal<unknown>>();

function stored(): Record<string, unknown> {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as unknown;
    return parsed !== null && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
for (const [name, value] of Object.entries(stored())) cells.set(name, signal(value));

function cell(name: string): Signal<unknown> {
  const found = cells.get(name);
  if (found) return found;
  const made = signal<unknown>(undefined);
  cells.set(name, made);
  return made;
}
function save(): void {
  const kept = [...cells].flatMap(([name, { value }]) =>
    value === undefined ? [] : [[name, value] as const],
  );
  sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)));
}

// Read while a component draws, this draws it again when the value changes.
export function recall<T>(name: string, initial: T): T {
  const value = cell(name).value;
  return value === undefined ? initial : (value as T);
}
export function remember(name: string, value: unknown): void {
  cell(name).value = value;
  save();
}
// Forgets every value with a name starting so.
export function forgetUnder(start: string): void {
  for (const [name, held] of cells) if (name.startsWith(start)) held.value = undefined;
  save();
}
