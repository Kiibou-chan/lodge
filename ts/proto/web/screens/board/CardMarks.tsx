import { Flag, Hand, Play } from "lucide-preact";
import { isQuiet, type Marks } from "./marks.ts";

// What needs a look on a task: that it waits for the person, a running session, and flags.
export function CardMarks({ marks }: { readonly marks: Marks }) {
  if (isQuiet(marks)) return null;
  return (
    <ul class="card-marks">
      {marks.waits > 0 && (
        <li data-tone="question">
          <Hand size={13} aria-hidden="true" />
          {marks.waits === 1 ? "Waiting for you" : `${marks.waits} waiting for you`}
        </li>
      )}
      {marks.flags.map((flag) => (
        <li key={flag} data-tone="flag">
          <Flag size={13} aria-hidden="true" />
          {flag}
        </li>
      ))}
      {marks.running !== null && (
        <li data-tone="go">
          <Play size={13} aria-hidden="true" />
          {marks.running}
        </li>
      )}
    </ul>
  );
}
