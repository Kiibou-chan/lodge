import type { Point } from "./view.ts";

// What the person has put down for one open point and not sent yet: the choices she took, and
// her own words beside them.
export interface PointDraft {
  readonly picks: readonly string[];
  readonly own: string;
}
export type PointDrafts = Readonly<Record<string, PointDraft>>;
export const POINT_DRAFTS = "draft/points";
export const NO_DRAFT: PointDraft = { picks: [], own: "" };

// The answer a draft sends: each choice taken and then her own words, one per line.
export const answerOf = (draft: PointDraft) =>
  [...draft.picks, draft.own.trim()].filter((line) => line !== "").join("\n");

// The draft an answer came from, for an answer handed back by going back in the chat.
export function draftOf(point: Pick<Point, "choices"> | undefined, answer: string): PointDraft {
  const lines = answer.split("\n");
  const picks = lines.filter((line) => point?.choices.includes(line));
  return { picks, own: lines.filter((line) => !picks.includes(line)).join("\n") };
}

// Takes a choice or lets go of it; a point that takes one choice keeps only the latest.
export function toggled(point: Point, draft: PointDraft, choice: string): PointDraft {
  if (draft.picks.includes(choice))
    return { ...draft, picks: draft.picks.filter((each) => each !== choice) };
  return { ...draft, picks: point.several ? [...draft.picks, choice] : [choice] };
}
