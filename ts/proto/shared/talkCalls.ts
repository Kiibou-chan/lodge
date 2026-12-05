// The calls of a plan's talk, as both sides keep them in a chat's list. Each task of a plan (its
// contract, its rows, its shape of the code) has a talk before it: the plan's session frames and
// asks, and a session in the author's seat, or the author herself, answers.
import type { Owner } from "./areas.ts";

// The task a talk comes before.
export type TalkTask = "contract" | "plan" | "shape";
export const TALK_TASKS: readonly TalkTask[] = ["contract", "plan", "shape"];
// What a question to the author is asked in: a task's talk, or the build of a plan, where the
// coordinator asks her what it cannot answer.
export type AskedIn = TalkTask | "build";
// What each talk comes before, as it stands in a sentence.
export const TALK_NAMES: Readonly<Record<TalkTask, string>> = {
  contract: "contract",
  plan: "steps",
  shape: "shape of the code",
};
// A later task that something is set aside for.
export type LaterTask = "plan" | "shape" | "build";

// An area of a talk, defined by the things that belong to it, with who decides in it.
export interface TalkArea {
  readonly name: string;
  readonly decides: Owner;
  readonly belongs: readonly string[];
}
// One way to answer a question for the author, with what it means for her.
export interface TalkWay {
  readonly text: string;
  readonly means: string;
}
export const WAYS_MIN = 2;
export const WAYS_MAX = 4;
interface Of {
  readonly of: string;
  readonly task: TalkTask;
}
interface AskedOf {
  readonly of: string;
  readonly task: AskedIn;
}
export type TalkCall =
  // The session's map of the talk's areas, in place of the one before.
  | ({ readonly tool: "talk-areas"; readonly areas: readonly TalkArea[] } & Of)
  // The session settled one thing. `key` names it for later calls.
  | ({
      readonly tool: "talk-settle";
      readonly key: string;
      readonly area: string;
      readonly thing: string;
      readonly text: string;
      // What it rests on: a record, an answer in the talk, or an address.
      readonly source: string;
      // Whether it is the author's to decide and the sessions assumed it.
      readonly assumption?: boolean;
      // The way not taken.
      readonly insteadOf?: string;
      // The question for the author whose expected answer it assumes, by its key.
      readonly assumes?: string;
      // The question for the author that her answer settled with it, by its key.
      readonly answers?: string;
      // With `answers`: the ID of her answer to it, or of her message, that `source` quotes.
      readonly answeredBy?: string;
    } & Of)
  // The session asks the author one thing, which does not stop the talk.
  | ({
      readonly tool: "talk-ask";
      readonly key: string;
      readonly area: string;
      readonly text: string;
      // What the sessions do until she answers; where there are ways, the text of the assumed one.
      readonly would: string;
      readonly ways?: readonly TalkWay[];
      // The index of the way that holds until she answers.
      readonly assumed?: number;
    } & AskedOf)
  // The session set something aside for a later task.
  | ({ readonly tool: "talk-later"; readonly for: LaterTask; readonly thing: string } & Of)
  // The session took back settled things or questions, by their keys.
  | ({ readonly tool: "talk-withdraw"; readonly keys: readonly string[] } & Of)
  // The session laid something out and asked it of the seat.
  // `toAsk` is its list of the matters still to ask after this one, in order, and `raised` what
  // the last answer brought up, each with where it went.
  | ({
      readonly tool: "talk-say";
      readonly text: string;
      readonly toAsk: readonly string[];
      readonly raised?: readonly string[];
      // A few words naming the matter of the exchange, for its heading.
      readonly about?: string;
    } & Of)
  // The session in the author's seat answered what was asked last. With a `key` it is the
  // author's own answer to the question of that key (by "person"): `text` is the chosen way's text
  // or her own words, and `way` the index of the way she chose.
  | ({
      readonly tool: "talk-answer";
      readonly text: string;
      readonly key?: string;
      readonly way?: number;
    } & AskedOf)
  // What the check found in the session's last turn of the talk, each as a sentence.
  | ({ readonly tool: "talk-check"; readonly findings: readonly string[] } & Of)
  // The session has nothing left to ask in this talk.
  // The session has nothing left to ask in this talk. `left` says what became of each matter
  // that was still on its list.
  | ({ readonly tool: "talk-done"; readonly left?: readonly string[] } & Of)
  // A read of the talk as it was about to end found matters it had not asked, each as a sentence.
  | ({ readonly tool: "talk-missed"; readonly findings: readonly string[] } & Of)
  // The author chose who answers in the talks of a plan: a session in her seat, or herself.
  | { readonly tool: "talk-seat"; readonly of: string; readonly to: "agent" | "author" };
