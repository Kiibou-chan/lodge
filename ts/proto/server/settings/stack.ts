// Every level a setting is looked up along, nearest first, with what each level sets and which one
// holds; the page draws it as a stack.
import type { Suggests } from "../../shared/planCalls.ts";
import type { SettingFrom } from "../../shared/sessions.ts";
import type { KeptSettings } from "./keep.ts";

// One level of the chain, as the settings desk walks it.
interface Link {
  readonly from: SettingFrom;
  readonly scope?: string;
  readonly suggests?: Suggests;
}
export interface Level {
  readonly from: SettingFrom;
  // What this level sets; null where it sets nothing.
  readonly value: string | null;
  // Whether this is the level whose value holds.
  readonly holds: boolean;
}

const suggested = (suggests: Suggests, key: string) =>
  key.endsWith(".model") ? suggests.model : key.endsWith(".effort") ? suggests.effort : undefined;

// The levels of a key, ending with what the prototype uses where no level sets anything.
export function stackAlong(
  kept: KeptSettings,
  key: string,
  links: readonly Link[],
  fallback: string | null,
): readonly Level[] {
  const values = links.map(
    (link) =>
      (link.suggests !== undefined
        ? suggested(link.suggests, key)
        : kept.values[link.scope ?? ""]?.[key]) ?? null,
  );
  const first = values.findIndex((value) => value !== null);
  return [
    ...links.map((link, at) => ({
      from: link.from,
      value: values[at] ?? null,
      holds: at === first,
    })),
    { from: { kind: "default" }, value: fallback, holds: first < 0 },
  ];
}
