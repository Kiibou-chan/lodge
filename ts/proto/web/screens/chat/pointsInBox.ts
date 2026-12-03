import { createContext } from "preact";
import { useContext } from "preact/hooks";

// The ID of the box at the top of the page beside a chat where that box carries the open points
// and their answers. The chat and the page then show the points without controls and point to
// the box.
const Carried = createContext<string | null>(null);
export const PointsInBoxHere = Carried.Provider;

// The ID of the box that carries the open points, or null where the chat carries them itself.
export const usePointsInBox = (): string | null => useContext(Carried);
