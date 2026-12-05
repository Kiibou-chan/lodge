import { CircleCheck, CircleDashed, type LucideIcon } from "lucide-preact";

interface Mark {
  readonly icon: LucideIcon;
  readonly tone: string;
  readonly title: string;
}
const SETTLED: Mark = { icon: CircleCheck, tone: "confirm", title: "Settled" };
const ASSUMED: Mark = { icon: CircleDashed, tone: "question", title: "Assumed for you" };

// The mark of a thing a talk settled, as the chat and the list beside it draw it: a tick, or a
// dashed circle where the session assumed it for the author.
export const settledMark = (assumption: boolean): Mark => (assumption ? ASSUMED : SETTLED);
