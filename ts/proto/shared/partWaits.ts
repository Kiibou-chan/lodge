// What waits for the author in the chats and the builds, as items of the waiting list, beside
// the proposals the chats list themselves. The server makes them and the page shows them.

// point: an open point of a chat. questions: a plan's detail questions wait for her sort. look: a
// built step waits for her look. findings: findings and choices of a build wait for her answer.
// asks: a builder's question the coordinator passed on to her. card: a question the coordinator of
// a build raised in the build chat. permission: a build asks to run a command, to use a Git
// repository, or to run without the sandbox.
export type PartWaitWhat =
  | "point"
  | "questions"
  | "look"
  | "findings"
  | "asks"
  | "card"
  | "permission";

export interface PartWait {
  readonly kind: "part";
  readonly what: PartWaitWhat;
  // Unique in its project while it waits.
  readonly id: string;
  readonly project: string;
  readonly question: string;
  readonly options: readonly string[];
  // The part or subpart it is in, with its name; null for the project's chat.
  readonly about: { readonly id: string; readonly title: string } | null;
  readonly task: null;
  readonly by: string;
  readonly at: string;
  readonly answers: readonly never[];
  // The plan whose page or chat carries it; null for the project's chat.
  readonly plan: string | null;
  // The build whose page carries it.
  readonly build: { readonly step: string; readonly run: string } | null;
}
