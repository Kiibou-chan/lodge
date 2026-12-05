import { createContext } from "preact";
import { useContext } from "preact/hooks";

// The steps whose builder's question went to the author, where the page knows them from the
// plan's chat; null where it does not, and the chips then say only that the builder asks.
const Passed = createContext<ReadonlySet<string> | null>(null);
export const PassedHere = Passed.Provider;
export const usePassed = () => useContext(Passed);
