import {
  type AgentKind,
  BRIEF_LIMIT,
  CLOUD_ARGUMENT_LIMIT,
  encodeUtf8,
  isWorkItemId,
  MODES,
  Raises,
  type Task,
} from "#core";
import type { DispatchDeps, LaunchAnswer, LaunchRequest } from "./dispatch-model.ts";
import { endQuietly } from "./dispatch-runs.ts";
import { neverStarted, unstarted } from "./dispatch-unstarted.ts";
import { LodgeError } from "./errors.ts";
import { type Actor, agent, type Writer } from "./ports.ts";
import type { RunPlace, RunStamp } from "./run-model.ts";
import type { StartAnswer } from "./runner-hub.ts";
import { MAX_TOTAL_PER_ROOT, type StartVerdict } from "./start-rules.ts";
import type { StepStart } from "./workflow-ports.ts";

type Allowed = Extract<StartVerdict, { kind: "allowed" }>;
// A cloud brief's bytes, leaving 1 KiB of the runner's `--cloud=` argument for lodge's own line.
const CLOUD_BRIEF_LIMIT = CLOUD_ARGUMENT_LIMIT - 1024;
export const refused = (why: string): LaunchAnswer => ({ kind: "refused", why });
const opening = (session: string) =>
  `lodge opened this thread for session ${session}; its replies and your answers go here.`;

// A request's fields, field by field; a LodgeError for an unknown agent, a task or subject that
// is not an ID of its kind, a step that is not text, or a person's launch without what she read.
export function checkedRequest(actor: Actor, given: LaunchRequest): LaunchRequest {
  const { project, task, agent: kind, subject, seen } = given;
  const step = given.step ?? null;
  if (step !== null && typeof step !== "string")
    throw new LodgeError("a launch names the step it is for by its name, or none");
  if (typeof kind !== "string" || !Object.hasOwn(MODES, kind))
    throw new LodgeError("a launch names claude-code, codex, or cloud as its agent");
  if (typeof task !== "string" || !isWorkItemId("k", task))
    throw new LodgeError("a launch names its task by its k- ID");
  if (subject !== null && (typeof subject !== "string" || !isWorkItemId("a", subject)))
    throw new LodgeError("a launch's subject is an artefact's a- ID, or none for the task");
  checkedSeen(actor, seen);
  return { project, task, agent: kind, subject, seen, step };
}
export function checkedSeen(actor: Actor, seen: number | null): void {
  if (seen === null ? actor.kind === "person" : !Number.isSafeInteger(seen) || seen < 0)
    throw new LodgeError("a launch names the last event of the task you read, as a whole number");
}
// The task, when it may be launched on now: assigned, open, and unchanged since seen.
export async function launchable(
  deps: Pick<DispatchDeps, "tasks" | "lastEvent">,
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
// For a session's start: a refusal when the chain's placements and the open starts its sessions,
// live or ended, asked for, but the one being accepted, already reach MAX_TOTAL_PER_ROOT.
export async function overLimit(
  deps: DispatchDeps,
  project: string,
  verdict: Allowed,
  accepting: string | null,
): Promise<LaunchAnswer | null> {
  if (verdict.starter === "person") return null;
  const chain = await deps.placements.counts(project, verdict.starter);
  const members = new Set(chain.members);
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
  readonly actor: Writer;
  readonly task: string;
  readonly agent: AgentKind;
  readonly subject: string | null;
  readonly verdict: Allowed;
  readonly machine: string;
  // Whether the start is written to the person's list once it has started.
  readonly flag: boolean;
  // A step run's place and the start its gate allowed, null for a plain run, and the run's stamp.
  readonly place: RunPlace | null;
  readonly stamp: RunStamp | null;
  readonly start: StepStart | null;
}
// Record the run, open its thread, place it, and ask the runner to start it; a session whose
// start fails, is refused, is lost, or whose starter ended meanwhile is ended, which revokes its
// token, within this call, and so is a started one whose started item or start is not recorded.
export async function begin(
  deps: DispatchDeps,
  b: Begin,
  gaveUp: (project: string, session: string) => void,
): Promise<LaunchAnswer> {
  const brief = await deps.brief(b.project, b.task);
  const size = encodeUtf8(brief).length;
  if (size === 0 || size > BRIEF_LIMIT)
    return refused(`the brief of ${b.task} is empty or over 1 MiB; shorten the task's text`);
  if (b.agent === "cloud" && size > CLOUD_BRIEF_LIMIT)
    return refused(`the brief of ${b.task} is over ${CLOUD_BRIEF_LIMIT} bytes for a cloud session`);
  const { session, secret } = await deps.runs.startRun(b.project, b.task, b.agent, b.actor, {
    token: b.agent === "claude-code",
    place: b.place,
    stamp: b.stamp,
  });
  let answer: StartAnswer | null;
  try {
    answer = await placedAndAsked(deps, b, session, secret, brief);
  } catch (error) {
    await endQuietly(deps.runs.endRun, b.project, session);
    throw error;
  }
  if (answer === null) {
    await unstarted(deps, b, session, answer, gaveUp);
    return refused(`session ${b.verdict.starter}, which asked for this start, has ended`);
  }
  if (answer.kind !== "started") {
    await unstarted(deps, b, session, answer, gaveUp);
    return refused(neverStarted(session, answer));
  }
  const { starter, root } = b.verdict;
  try {
    if (b.flag)
      await deps.items.flag(b.project, b.task, b.agent, starter, root, session, {
        step: b.place?.step ?? null,
        role: b.place?.role ?? null,
      });
    await deps.placements.started(b.project, session, answer.mode, answer.cloud);
    if (b.start !== null) await deps.steps.gate.started(b.start, session);
  } catch (error) {
    if (b.agent !== "cloud") deps.hub.stop(b.machine, session);
    await endQuietly(deps.runs.endRun, b.project, session);
    throw error;
  }
  return { kind: "started", session, machine: b.machine, cloud: answer.cloud };
}
// Open the session's thread, place it, and ask the runner to start it; null, with nothing asked,
// when the session that asked for it is no longer live.
async function placedAndAsked(
  deps: DispatchDeps,
  b: Begin,
  session: string,
  secret: string | null,
  brief: string,
): Promise<StartAnswer | null> {
  const { verdict } = b;
  const mode = b.agent === "cloud" ? "" : verdict.mode;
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
  if (thread === undefined) throw new LodgeError(`the thread of session ${session} was not opened`);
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
  if (
    starter !== "person" &&
    starter !== "lodge" &&
    !(await deps.placements.ofSession(b.project, starter))?.live
  )
    return null;
  return deps.hub.start(b.machine, {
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
}
