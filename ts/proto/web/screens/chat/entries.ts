import { type Held, heldOf, takenOver } from "../../../shared/held.ts";
import type { ChatEvent } from "../../api/chat.ts";

export { type Held, heldOf };

// What later records took over, by what held it before: a record that extends an entry holds it
// from then on, and so does a record that folds further entries into it.
export const extendedIn = (events: readonly ChatEvent[]): ReadonlySet<string> =>
  takenOver(
    events.flatMap((event) => (event.kind === "call" && event.tool === "add" ? [event] : [])),
  );
