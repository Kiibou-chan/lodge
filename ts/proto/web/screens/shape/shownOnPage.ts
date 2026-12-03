import { createContext } from "preact";
import { useContext } from "preact/hooks";

// The plan whose shape of the code the page beside a chat shows in full, and the ID of the
// element that holds it. A card in the chat for that shape then points to it.
interface ShownOnPage {
  readonly of: string;
  readonly at: string;
}
const Shown = createContext<ShownOnPage | null>(null);
export const ShownOnPageHere = Shown.Provider;

// Where the page shows the shape of the code of this plan, or null where it does not.
export function useShownOnPage(of: string): string | null {
  const shown = useContext(Shown);
  return shown?.of === of ? shown.at : null;
}
