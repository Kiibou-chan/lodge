import { type ComponentChildren, createContext } from "preact";
import { useContext } from "preact/hooks";

// The words of the project that mean something particular in it, with what each means.
export interface KnownTerm {
  readonly id: string;
  readonly word: string;
  readonly means: string;
}
const NONE: readonly KnownTerm[] = [];
const Known = createContext<readonly KnownTerm[]>(NONE);

export const useKnownTerms = () => useContext(Known);

// Makes the terms known to every text below that marks them.
export function TermsProvider({
  terms,
  children,
}: {
  readonly terms: readonly KnownTerm[];
  readonly children: ComponentChildren;
}) {
  return <Known.Provider value={terms}>{children}</Known.Provider>;
}
