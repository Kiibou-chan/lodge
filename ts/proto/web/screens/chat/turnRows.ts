import type { TurnStep } from "../../api/chat.ts";
import { REPLY, rowText } from "./turnWords.ts";

// What the server calls a turn that does nothing it names.
const UNNAMED = "Working";
const THINKING = "Thinking";
// The session's process ends a moment after its reply is taken.
const FINISHING = "Finishing the turn";

// One line of the list a running turn shows: what was done or is being done, and for how long.
export interface TurnRow {
  readonly text: string;
  // What its calls were about, such as the IDs of the records read or the text of a search.
  readonly targets: readonly string[];
  readonly ms: number;
  readonly now: boolean;
}

// The lines of a running turn. Calls of one kind in a row are one line. A line's time runs from
// the end of the line before it, so that it holds the thinking that led to its calls, and the
// times add up to the turn's.
export function turnRows(
  turn: { readonly since: string; readonly steps: readonly TurnStep[] },
  status: string,
  now: number,
): TurnRow[] {
  const done: { group: string; count: number; ms: number; targets: string[] }[] = [];
  let reached = Date.parse(turn.since);
  for (const step of turn.steps) {
    if (step.to === undefined) continue;
    const group = step.refused ? (step.kind === REPLY ? "back say" : "back") : step.kind;
    const ms = Math.max(0, Date.parse(step.to) - reached);
    reached = Math.max(reached, Date.parse(step.to));
    const last = done.at(-1);
    const targets = step.target === undefined ? [] : [step.target];
    if (last?.group === group) {
      last.count += 1;
      last.ms += ms;
      last.targets.push(...targets.filter((target) => !last.targets.includes(target)));
    } else done.push({ group, count: 1, ms, targets });
  }
  const running = turn.steps.find((step) => step.to === undefined);
  const idle = done.at(-1)?.group === REPLY ? FINISHING : THINKING;
  return [
    ...done.map(({ group, count, ms, targets }) => ({
      text: rowText(group, count, targets, false),
      // A line whose calls named only some of what they were about counts them instead.
      targets: targets.length === count ? targets : [],
      ms,
      now: false,
    })),
    {
      // A call that waits for a check says so through the turn's status.
      text:
        status !== UNNAMED
          ? status
          : running
            ? rowText(running.kind, 1, running.target ? [running.target] : [], true)
            : idle,
      targets: status === UNNAMED && running?.target ? [running.target] : [],
      ms: Math.max(0, now - reached),
      now: true,
    },
  ];
}
