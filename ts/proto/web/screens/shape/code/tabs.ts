// The files opened as tabs, and the one shown.
export interface Tabs {
  readonly tabs: readonly string[];
  readonly active: string | null;
}

export const openTab = ({ tabs }: Tabs, path: string): Tabs => ({
  tabs: tabs.includes(path) ? tabs : [...tabs, path],
  active: path,
});

// Closing the tab shown shows the one that takes its place, or the one before where it was last.
export function closeTab({ tabs, active }: Tabs, path: string): Tabs {
  const at = tabs.indexOf(path);
  if (at < 0) return { tabs, active };
  const rest = tabs.filter((each) => each !== path);
  return { tabs: rest, active: active === path ? (rest[at] ?? rest.at(-1) ?? null) : active };
}
