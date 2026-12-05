// The go of the session that the author confirms afterwards, as a chat's list of calls gives it.
// Her confirmation is a record of hers only: no gate and no approval reads it.
import type { Level, Listed } from "./planCalls.ts";
import type { Planning } from "./plans.ts";
import { runOf } from "./run.ts";
import { visible } from "./takeback.ts";

export type GoLevel = Exclude<Level, "step">;
export interface SessionGo {
  // The proposal the session accepted on its own, which the confirmation names.
  readonly proposal: string;
  // Whether she confirmed that go.
  readonly confirmed: boolean;
}

interface Proposing extends Listed {
  readonly operation: string;
  readonly value: string;
}
interface Answering extends Listed {
  readonly proposal: string;
  readonly accept: boolean;
}
interface Confirming extends Listed {
  readonly proposal: string;
}
const called = (event: Listed, tool: string) => event.kind === "call" && event.tool === tool;

// The go of the session that stands for one stage of a plan: the last proposal of that stage the
// session accepted, while the stage's go is still the session's. A later revision of the stage
// has a go of its own, so a confirmation of the earlier go no longer counts. Null where the stage
// has no go, or has her own.
export function sessionGo(
  events: readonly Listed[],
  planning: Planning,
  of: string,
  level: GoLevel,
): SessionGo | null {
  const task = runOf(planning, of)?.tasks.find((each) => each.level === level);
  if (task?.state !== "done" || task.by !== "session") return null;
  const standing = visible(events);
  const asked = new Map(
    standing.filter((event) => called(event, "propose")).map((event) => [event.id, event]),
  );
  const answer = standing
    .filter((event): event is Answering => called(event, "answer"))
    .filter((event) => {
      const proposal = asked.get(event.proposal) as Proposing | undefined;
      return event.accept && proposal?.operation === level && proposal.value === of;
    })
    .at(-1);
  if (!answer || answer.by !== "session") return null;
  const confirmed = standing.some(
    (event) =>
      called(event, "go-confirm") &&
      event.by === "person" &&
      (event as Confirming).proposal === answer.proposal,
  );
  return { proposal: answer.proposal, confirmed };
}
