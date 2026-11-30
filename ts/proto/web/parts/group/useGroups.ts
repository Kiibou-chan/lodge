import { useRemembered } from "../Memory.tsx";

interface View {
  // The groups the person folded or unfolded herself.
  readonly fold: Readonly<Record<string, boolean>>;
  // The groups she asked to see in full.
  readonly full: readonly string[];
}
const PLAIN: View = { fold: {}, full: [] };

// A group shows this many items until it is asked for the rest.
const SHORT = 5;

// How the groups of one list are shown, remembered under the list's name.
export function useGroups(list: string) {
  const [view, setView] = useRemembered<View>(`groups/${list}`, PLAIN);
  const folded = (id: string, atFirst = false) => view.fold[id] ?? atFirst;
  return {
    folded,
    toggleFold: (id: string, atFirst = false) =>
      setView({ ...view, fold: { ...view.fold, [id]: !folded(id, atFirst) } }),
    toggleLength: (id: string) =>
      setView({
        ...view,
        full: view.full.includes(id) ? view.full.filter((each) => each !== id) : [...view.full, id],
      }),
    // How many of a group's items its rows leave out, or undefined for a group too short to be
    // shortened.
    rest: (items: readonly unknown[], rows: readonly unknown[]) =>
      items.length > SHORT ? items.length - rows.length : undefined,
    // The first few of a group's items, or all of them when asked or when the open item lies
    // further down.
    shortened<T>(id: string, items: readonly T[], isOpen: (item: T) => boolean): readonly T[] {
      const short = items.slice(0, SHORT);
      const hidesOpen = items.some(isOpen) && !short.some(isOpen);
      return view.full.includes(id) || hidesOpen ? items : short;
    },
  };
}
