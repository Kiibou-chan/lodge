import { ActKind, cleanText, oneLine, orderInstant, ruleFor, workItemKind } from "#core";
import type { HeldAct, HeldState } from "./act-model.ts";
import { LodgeError } from "./errors.ts";
import { type Actor, actorText } from "./ports.ts";
import { ownTask } from "./session-rules.ts";
import type { Wiring } from "./state.ts";
import type { ActHandlers, Settings } from "./workflow-ports.ts";

// What an agent relays: the act, the person it is done for, and her words.
export type ActRequest = Omit<HeldAct, "kind" | "by">;
export interface ActPorts {
  readonly handlers: ActHandlers;
  readonly settings: Pick<Settings, "acts">;
  // The members of the request's project.
  readonly members: { has(person: string): boolean };
  // The ID of the project token the actor holds; null for a session token or none.
  readonly token: string | null;
}
export interface Relayed {
  readonly seq: number | null;
  readonly state: HeldState | null;
  readonly problems: readonly string[];
}
const TASK_ACTS: ReadonlySet<ActKind> = new Set(["go", "send-back", "reopen"]);
// Whether kind acts on a task or on the whole project; null for message, which does either.
export function actScope(kind: ActKind): "task" | "project" | null {
  if (kind === "message") return null;
  return TASK_ACTS.has(kind) ? "task" : "project";
}
// Who did an act: the agent's actor text with the session or project token it acted through.
function author(actor: Actor, token: string | null): string {
  const text = actorText(actor);
  if (actor.kind === "agent" && actor.session !== null)
    return `${text} (session ${actor.session.id})`;
  return token === null ? text : `${text} (token ${token})`;
}

function cleaned(request: ActRequest): ActRequest | string {
  const words = cleanText(request.words),
    where = oneLine(cleanText(request.where)),
    when = request.when === null ? null : oneLine(cleanText(request.when));
  if (!words) return "words: her words are required";
  if (!where) return "where: the place of her words is required";
  if (when === "") return "when: leave it out, or say when she said it";
  return { ...request, words, where, when };
}
// The first reason w's actor may not relay request, in the order section 4 names; null when none.
async function refusal(w: Wiring, ports: ActPorts, request: ActRequest): Promise<string | null> {
  const actor = w.actor;
  if (actor.kind !== "agent") return "a person acts directly, not through relay";
  if (!ports.members.has(request.person))
    return `${request.person} is not a member of project ${request.project}`;
  const scope = actScope(request.act);
  if (scope === "task" || (scope === null && request.task !== null)) {
    if (request.task === null) return `${request.act} names the task it acts on`;
    const item =
      workItemKind(request.task) === "task" ? await w.store.workItem(request.task) : null;
    if (item === null) return `no task named ${request.task}`;
    if (!ownTask(actor, item, item.creator))
      return `this session may act only on its own task, not on ${request.task}`;
  } else if (scope === "project") {
    if (request.task !== null) return `${request.act} acts on the whole project, not on a task`;
    if (actor.session !== null)
      return "a session token relays no act on the whole project; ask with a project token";
  }
  return null;
}
// Hold an act an agent does in a person's name; under at-once apply it as the agent, flagged.
export async function relayAct(w: Wiring, ports: ActPorts, request: ActRequest): Promise<Relayed> {
  const refused = (problems: readonly string[]): Relayed => ({ seq: null, state: null, problems });
  const clean = cleaned(request);
  if (typeof clean === "string") return refused([clean]);
  const why = await refusal(w, ports, clean);
  if (why !== null) return refused([why]);
  const handler = ports.handlers[clean.act];
  if (handler === undefined) return refused(["nothing handles this act yet"]);
  const problems = await handler.check(clean.project, w.actor, clean.payload, {
    person: clean.person,
    task: clean.task,
  });
  if (problems.length) return refused(problems);
  const { project, act, person, task, words, where, when, payload } = clean;
  const by = author(w.actor, ports.token);
  const seq = await w.store.hold({
    kind: "act",
    project,
    act,
    person,
    by,
    task,
    words,
    where,
    when,
    payload,
  });
  if (ruleFor(await ports.settings.acts(project), act) !== "at-once")
    return { seq, state: "open", problems: [] };
  try {
    const stamp = { seq, event: "act-applied", from: "open", by: "agent" } as const;
    if ((await handler.apply(project, w.actor, payload, stamp, { person, task })) !== "already")
      return { seq, state: "flagged", problems: [] };
  } catch (error) {
    if (!(error instanceof LodgeError)) throw error;
    const declined = { seq, event: "act-declined", from: "open", by: "agent" } as const;
    if ((await w.store.mark(declined, `could not apply: ${error.message}`)) === "done")
      return { seq, state: "declined", problems: [error.message] };
  }
  const now = (await w.store.actHistory()).find((a) => a.seq === seq);
  return { seq, state: now?.state ?? null, problems: [] };
}
export interface HeldCount {
  readonly act: ActKind;
  readonly waiting: number;
  readonly settled: number;
  readonly waitedMinutes: number;
  readonly flagged: number;
  readonly confirmed: number;
  readonly reversed: number;
  readonly minutesToConfirm: number;
}
const minutes = (from: string, to: string) => (orderInstant(to) - orderInstant(from)) / 60_000;
// Per kind of act: held rows waiting and settled by a person, with the minutes they waited;
// flagged rows unconfirmed, confirmed, and reversed, with the minutes to Confirm apart.
export async function heldCounts(w: Wiring): Promise<readonly HeldCount[]> {
  const counts = new Map<ActKind, HeldCount>();
  for (const a of await w.store.actHistory()) {
    const c = counts.get(a.act) ?? {
      act: a.act,
      waiting: 0,
      settled: 0,
      waitedMinutes: 0,
      flagged: 0,
      confirmed: 0,
      reversed: 0,
      minutesToConfirm: 0,
    };
    const { settled, applied } = a;
    const held = applied === null && settled !== null && settled.by === "person";
    counts.set(a.act, {
      ...c,
      waiting: c.waiting + (a.state === "open" ? 1 : 0),
      settled: c.settled + (held ? 1 : 0),
      waitedMinutes: c.waitedMinutes + (held ? minutes(a.held, settled.at) : 0),
      flagged: c.flagged + (a.state === "flagged" ? 1 : 0),
      confirmed: c.confirmed + (applied !== null && a.state === "approved" ? 1 : 0),
      reversed: c.reversed + (a.state === "reversed" ? 1 : 0),
      minutesToConfirm:
        c.minutesToConfirm +
        (applied !== null && a.state === "approved" && settled !== null
          ? minutes(applied, settled.at)
          : 0),
    });
  }
  return Object.values(ActKind).flatMap((kind) => {
    const c = counts.get(kind);
    return c
      ? [
          {
            ...c,
            waitedMinutes: Math.round(c.waitedMinutes),
            minutesToConfirm: Math.round(c.minutesToConfirm),
          },
        ]
      : [];
  });
}
