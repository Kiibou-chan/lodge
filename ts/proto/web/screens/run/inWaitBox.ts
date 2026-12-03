import { createContext } from "preact";
import { useContext } from "preact/hooks";

// The proposal whose go the box at the top of the page beside a chat carries, and the ID of that
// box. The proposal's card in the chat then points to the box instead of carrying the go itself.
interface InWaitBox {
  readonly proposal: string;
  readonly at: string;
}
const Carried = createContext<InWaitBox | null>(null);
export const InWaitBoxHere = Carried.Provider;

// Where the box at the top carries the go of this proposal, or null where it does not.
export function useInWaitBox(proposal: string): string | null {
  const carried = useContext(Carried);
  return carried?.proposal === proposal ? carried.at : null;
}
