import type { TurnStep } from "../../api/chat.ts";

// How a kind of call reads while it runs, and once one or several of it are done.
interface Words {
  readonly doing: string;
  readonly did: (count: number) => string;
}
// A call that makes one thing each time: several of them are counted.
const makes = (doing: string, done: string, one: string, many: string): Words => ({
  doing: `${doing} ${one}`,
  did: (count) => (count === 1 ? `${done} ${one}` : `${done} ${count} ${many}`),
});
// A call about one thing only: several of them say how often.
const does = (doing: string, done: string): Words => ({
  doing,
  did: (count) => (count === 1 ? done : `${done} ${count} times`),
});
const WORDS: Readonly<Record<string, Words>> = {
  "chat-read": does("Reading the chat", "Read the chat"),
  spec: does("Reading the specification", "Read the specification"),
  search: does("Searching the records", "Searched the records"),
  show: makes("Reading", "Read", "a record", "records"),
  "web-search": does("Searching the web", "Searched the web"),
  "web-page": makes("Reading", "Read", "a web page", "web pages"),
  "files-list": does("Listing the project’s files", "Listed the project’s files"),
  "file-read": makes("Reading", "Read", "a file", "files"),
  "files-search": does("Searching the project’s files", "Searched the project’s files"),
  say: does("Writing the reply", "Wrote the reply"),
  add: makes("Adding", "Added", "a record", "records"),
  replace: makes("Correcting", "Corrected", "a record", "records"),
  "open-point": makes("Opening", "Opened", "a point", "points"),
  discuss: does("Putting a point in discussion", "Put a point in discussion"),
  "settle-point": makes("Settling", "Settled", "a point", "points"),
  part: makes("Naming", "Named", "a part", "parts"),
  "part-edit": makes("Changing", "Changed", "a part", "parts"),
  "part-move": makes("Moving", "Moved", "a part", "parts"),
  place: does("Sorting records and points into parts", "Sorted records and points into parts"),
  "withdraw-parts": does("Taking back the parts", "Took back the parts"),
  todo: makes("Adding", "Added", "a to-do", "to-dos"),
  propose: makes("Making", "Made", "a proposal", "proposals"),
  contract: makes("Writing", "Wrote", "a contract", "contracts"),
  step: makes("Naming", "Named", "a row of the plan", "rows of the plan"),
  "step-edit": makes("Changing", "Changed", "a row of the plan", "rows of the plan"),
  "step-drop": makes("Taking back", "Took back", "a row of the plan", "rows of the plan"),
  shape: does("Writing the shape of the code", "Wrote the shape of the code"),
  decide: makes("Noting", "Noted", "a decision", "decisions"),
  "plan-read": does("Noting what it read", "Noted what it read"),
  "withdraw-proposal": does("Taking back a proposal", "Took back a proposal"),
  "suggest-name": does("Suggesting a name", "Suggested a name"),
  "suggest-preference": does("Suggesting a working preference", "Suggested a working preference"),
  "to-ask": does("Noting what is still to ask", "Noted what is still to ask"),
  heading: makes("Setting", "Set", "a heading", "headings"),
  reply: does("Replying in a thread", "Replied in a thread"),
  "chat-parts": does("Reading the parts", "Read the parts"),
  "chat-checks": does("Reading the checks", "Read the checks"),
  merge: does("Merging records", "Merged records"),
  share: makes("Sharing", "Shared", "a record with a further part", "records with further parts"),
  "roadmap-new": makes("Naming", "Named", "a rework", "reworks"),
  "part-again": makes("Taking up", "Took up", "a part again", "parts again"),
  "talk-areas": does("Naming the areas of the talk", "Named the areas of the talk"),
  "talk-say": does("Writing in the talk", "Wrote in the talk"),
  "talk-settle": makes("Settling", "Settled", "a thing in the talk", "things in the talk"),
  "talk-ask": {
    doing: "Asking you a question",
    did: (count) => (count === 1 ? "Asked you a question" : `Asked you ${count} questions`),
  },
  "talk-later": makes("Setting aside", "Set aside", "a thing for later", "things for later"),
  "talk-withdraw": does("Taking back what the talk settled", "Took back what the talk settled"),
  "talk-done": does("Ending the talk", "Ended the talk"),
  "pass-on": does(
    "Passing a matter to the project’s chat",
    "Passed a matter to the project’s chat",
  ),
  "pass-back": does("Passing an answer back", "Passed an answer back"),
};
const OTHER = makes("Taking", "Took", "a step", "steps");
// A call that was refused: the reply, which a check sends back, or any other.
const REPLY_BACK = does("", "Reply sent back by a check");
const CALL_BACK: Words = {
  doing: "",
  did: (count) => (count === 1 ? "Step sent back" : `${count} steps sent back`),
};
const REPLY = "say";
const wordsOf = (group: string) =>
  group === "back say" ? REPLY_BACK : group === "back" ? CALL_BACK : (WORDS[group] ?? OTHER);
// How one call of a kind reads once it is done, such as "Added a record".
export const callDone = (kind: string) => wordsOf(kind).did(1);
// What the server calls a turn that does nothing it names.
const UNNAMED = "Working";
const THINKING = "Thinking";
// The session's process ends a moment after its reply is taken.
const FINISHING = "Finishing the turn";

// One line of the list a running turn shows: what was done or is being done, and for how long.
export interface TurnRow {
  readonly text: string;
  // What the running call names, such as a record's title.
  readonly target?: string;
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
  const done: { group: string; count: number; ms: number }[] = [];
  let reached = Date.parse(turn.since);
  for (const step of turn.steps) {
    if (step.to === undefined) continue;
    const group = step.refused ? (step.kind === REPLY ? "back say" : "back") : step.kind;
    const ms = Math.max(0, Date.parse(step.to) - reached);
    reached = Math.max(reached, Date.parse(step.to));
    const last = done.at(-1);
    if (last?.group === group) {
      last.count += 1;
      last.ms += ms;
    } else done.push({ group, count: 1, ms });
  }
  const running = turn.steps.find((step) => step.to === undefined);
  const idle = done.at(-1)?.group === REPLY ? FINISHING : THINKING;
  return [
    ...done.map(({ group, count, ms }) => ({
      text: wordsOf(group).did(count),
      ms,
      now: false,
    })),
    {
      // A call that waits for a check says so through the turn's status.
      text: status !== UNNAMED ? status : running ? wordsOf(running.kind).doing : idle,
      ...(status === UNNAMED && running?.target ? { target: running.target } : {}),
      ms: Math.max(0, now - reached),
      now: true,
    },
  ];
}
