import {
  type AgentKind,
  BRIEF_LIMIT,
  encodeUtf8,
  isWorkItemId,
  MODES,
  Raises,
  type Task,
} from "#core";
import type { DispatchDeps, LaunchAnswer, LaunchRequest } from "./dispatch-model.ts";
import { LodgeError } from "./errors.ts";
import { type Actor, agent } from "./ports.ts";
import { MAX_TOTAL_PER_ROOT, type StartVerdict } from "./start-rules.ts";

type Allowed = Extract<StartVerdict, { kind: "allowed" }>;
export const refused = (why: string): LaunchAnswer => ({ kind: "refused", why });
const opening = (session: string) =>
  `lodge opened this thread for session ${session}; its replies and your answers go here.`;

// A request's fields, field by field; a LodgeError for an unknown agent, a task or subject that
// is not an ID of its kind, or a person's launch without what she read.
export function checkedRequest(actor: Actor, given: LaunchRequest): LaunchRequest {
  const { project, task, agent: kind, subject, seen } = given;
  if (typeof kind !== "string" || !Object.hasOwn(MODES, kind))
    throw new LodgeError("a launch names claude-code, codex, or cloud as its agent");
  if (typeof task !== "string" || !isWorkItemId("k", task))
    throw new LodgeError("a launch names its task by its k- ID");
  if (subject !== null && (typeof subject !== "string" || !isWorkItemId("a", subject)))
    throw new LodgeError("a launch's subject is an artefact's a- ID, or none for the task");
  checkedSeen(actor, seen);
  return { project, task, agent: kind, subject, seen };
}
export function checkedSeen(actor: Actor, seen: number | null): void {
  if (seen === null ? actor.kind === "person" : !Number.isSafeInteger(seen) || seen < 0)
    throw new LodgeError("a launch names the last event of the task you read, as a whole number");
}
// The task, when it may be launched on now: assigned, open, and unchanged since seen.
export async function launchable(
  deps: DispatchDeps,
  project: string,
  id: string,
  seen: number | null,
): Promise<Task | LaunchAnswer> {
  const { task } = await deps.tasks(project).show(id);
  if (task.assignee === null) return refused(`${id} has no assignee; assign the task first`);
  if (task.state === "done") return refused(`${id} is done; reopen it first`);
  if (seen !== null && seen < (await deps.lastEvent(project, id)))
    return refused(`${id} changed after you read it; read it again`);
  return task;
}
// For a session's start: a refusal when the chain's placements and the open starts its sessions
// asked for, but the one being accepted, already reach MAX_TOTAL_PER_ROOT.
export async function overLimit(
  deps: DispatchDeps,
  project: string,
  verdict: Allowed,
  accepting: string | null,
): Promise<LaunchAnswer | null> {
  if (verdict.starter === "person") return null;
  const chain = await deps.placements.counts(project, verdict.starter);
  const members = new Set([
    chain.top,
    ...(await deps.placements.below(project, chain.top)).map((p) => p.session),
  ]);
  const asked = (await deps.items.open(project)).filter(
    (i) => i.kind === "start" && i.id !== accepting && members.has(i.starter),
  ).length;
  return chain.total + asked >= MAX_TOTAL_PER_ROOT
    ? refused(
        `${MAX_TOTAL_PER_ROOT} sessions were already started or asked for in the chain started by ${chain.top}`,
      )
    : null;
}
export interface Begin {
  readonly project: string;
  readonly actor: Actor;
  readonly task: string;
  readonly agent: AgentKind;
  readonly subject: string | null;
  readonly verdict: Allowed;
  readonly machine: string;
}
// Record the run, open its thread, place it, and ask the runner to start it; a session whose
// start fails or is refused is ended, which revokes its token, within this call.
export async function begin(deps: DispatchDeps, b: Begin): Promise<LaunchAnswer> {
  const brief = await deps.brief(b.project, b.task);
  const size = encodeUtf8(brief).length;
  if (size === 0 || size > BRIEF_LIMIT)
    return refused(`the brief of ${b.task} is empty or over 1 MiB; shorten the task's text`);
  const { verdict } = b;
  const mode = b.agent === "cloud" ? "" : verdict.mode;
  const { session, secret } = await deps.runs.startRun(b.project, b.task, b.agent, b.actor, {
    token: b.agent !== "cloud",
  });
  let answer: Awaited<ReturnType<DispatchDeps["hub"]["start"]>>;
  try {
    const own = agent(null, { id: session, task: b.task });
    const written = await deps.write(
      b.project,
      own,
      b.subject ?? b.task,
      Raises.QUESTION,
      session,
      opening(session),
    );
    const thread = written.ids.find((id) => id.startsWith("q-"));
    if (thread === undefined)
      throw new LodgeError(`the thread of session ${session} was not opened`);
    const { starter, parent, root, depth } = verdict;
    await deps.placements.place(b.project, {
      session,
      task: b.task,
      machine: b.machine,
      kind: b.agent,
      mode,
      cloud: null,
      thread,
      relayed: 0,
      starter,
      parent,
      root,
      depth,
    });
    answer = await deps.hub.start(b.machine, {
      type: "start",
      session,
      project: b.project,
      task: b.task,
      agent: b.agent,
      brief,
      token: secret,
      mode,
      starter,
      root,
      depth,
    });
  } catch (error) {
    await deps.runs.endRun(b.project, session, null);
    throw error;
  }
  if (answer.kind !== "started") {
    await deps.runs.endRun(b.project, session, null);
    return refused(
      answer.kind === "lost"
        ? `the runner went away before it answered; session ${session} ended`
        : `the runner refused the start (${answer.reason}); session ${session} ended`,
    );
  }
  await deps.placements.started(b.project, session, answer.mode, answer.cloud);
  return { kind: "started", session, machine: b.machine, cloud: answer.cloud };
}
