import { type ComponentChildren, createContext } from "preact";
import { useContext } from "preact/hooks";
import { forgetUnder, recall, remember } from "../state/remembered.ts";

const At = createContext("");

interface Props {
  // What the parts inside belong to, such as one record or one waiting item.
  readonly at: string;
  readonly children: ComponentChildren;
}
// Names where the remembered state of the parts inside is kept, so that the same form or fold on
// two records keeps two states.
export function Memory({ at, children }: Props) {
  return <At.Provider value={`${useContext(At)}${at}/`}>{children}</At.Provider>;
}

// Like `useState`, but the value is still there when the person comes back to the place.
export function useRemembered<T>(name: string, initial: T): [T, (value: T) => void] {
  const key = useContext(At) + name;
  return [recall(key, initial), (value) => remember(key, value)];
}
// The full name under which `useRemembered(name, …)` keeps its value here.
export const useRememberedName = (name: string): string => useContext(At) + name;
// Forgets what the parts of the enclosing `Memory` remember.
export function useForget(): () => void {
  const at = useContext(At);
  return () => forgetUnder(at);
}
