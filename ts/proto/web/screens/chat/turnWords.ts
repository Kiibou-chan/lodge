// How a kind of call reads while it runs, and once one or several of it are done.
interface Words {
  readonly doing: string;
  readonly did: (count: number) => string;
  // How the line reads where it names what its calls were about: while one runs, once one is
  // done, and once several are.
  readonly about?: { readonly doing: string; readonly one: string; readonly many: string };
}
const bare = (noun: string) => noun.replace(/^an? /u, "");
// A call that makes one thing each time: several of them are counted.
const makes = (doing: string, done: string, one: string, many: string): Words => ({
  doing: `${doing} ${one}`,
  did: (count) => (count === 1 ? `${done} ${one}` : `${done} ${count} ${many}`),
  about: { doing: `${doing} ${bare(one)}`, one: `${done} ${bare(one)}`, many: `${done} ${many}` },
});
// A call about one thing only: several of them say how often.
// `about` joins what it was about, such as "for" a search; without it the line names nothing.
const does = (doing: string, done: string, about?: string): Words => ({
  doing,
  did: (count) => (count === 1 ? done : `${done} ${count} times`),
  ...(about === undefined
    ? {}
    : { about: { doing: `${doing} ${about}`, one: `${done} ${about}`, many: `${done} ${about}` } }),
});
const WORDS: Readonly<Record<string, Words>> = {
  "chat-read": does("Reading the chat", "Read the chat"),
  spec: does("Reading the specification", "Read the specification", "on"),
  search: does("Searching the records", "Searched the records", "for"),
  show: makes("Reading", "Read", "a record", "records"),
  "web-search": does("Searching the web", "Searched the web", "for"),
  "web-page": makes("Reading", "Read", "a web page", "web pages"),
  "files-list": does("Listing the project’s files", "Listed the project’s files"),
  "file-read": makes("Reading", "Read", "a file", "files"),
  "files-search": does("Searching the project’s files", "Searched the project’s files", "for"),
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
  step: makes("Naming", "Named", "a step of the plan", "steps of the plan"),
  "step-edit": makes("Changing", "Changed", "a step of the plan", "steps of the plan"),
  "build-steps": does("Reading the steps", "Read the steps"),
  "build-step": makes("Starting", "Started", "a builder", "builders"),
  "build-answer": makes("Answering", "Answered", "a builder", "builders"),
  "build-accept": makes("Accepting", "Accepted", "a step", "steps"),
  "build-pass": makes(
    "Giving",
    "Gave",
    "a builder’s question to the author",
    "builders’ questions to the author",
  ),
  "step-drop": makes("Taking back", "Took back", "a step of the plan", "steps of the plan"),
  shape: does("Writing the shape of the code", "Wrote the shape of the code"),
  decide: makes("Noting", "Noted", "a decision", "decisions"),
  "plan-shape": does("Reading the shape of the code", "Read the shape of the code"),
  "plan-read": does("Noting what it read", "Noted what it read"),
  "withdraw-proposal": does("Taking back a proposal", "Took back a proposal"),
  "suggest-name": does("Suggesting a name", "Suggested a name"),
  "suggest-preference": does("Suggesting a working preference", "Suggested a working preference"),
  "to-ask": does("Noting what is still to ask", "Noted what is still to ask"),
  heading: makes("Setting", "Set", "a heading", "headings"),
  reply: does("Replying in a thread", "Replied in a thread"),
  "chat-parts": does("Reading the parts", "Read the parts"),
  "chat-terms": does("Reading the terms", "Read the terms"),
  term: makes("Defining", "Defined", "a term", "terms"),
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
export const REPLY = "say";
export const wordsOf = (group: string) =>
  group === "back say" ? REPLY_BACK : group === "back" ? CALL_BACK : (WORDS[group] ?? OTHER);
// How one call of a kind reads once it is done, such as "Added a record".
export const callDone = (kind: string) => wordsOf(kind).did(1);
// What a line says of calls of one kind: named where they say what they were about, counted
// where they do not.
export function rowText(group: string, count: number, targets: readonly string[], now: boolean) {
  const words = wordsOf(group);
  if (words.about === undefined || targets.length === 0)
    return now ? words.doing : words.did(count);
  if (now) return words.about.doing;
  return targets.length === 1 ? words.about.one : words.about.many;
}
