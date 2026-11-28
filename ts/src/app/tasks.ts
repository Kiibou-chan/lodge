import { Raises, type Task, type TaskChange, TaskKind, type TaskRefusal } from "#core";
import { Conflict, Forbidden, LodgeError, NotFound } from "./errors.ts";
import type { Lodge } from "./lodge.ts";
import type { Actor, IdSource } from "./ports.ts";
import { ownTask } from "./session-rules.ts";
import type { Workflows } from "./workflow-ports.ts";
import { mintUnused } from "./writes.ts";

export interface Tasks {
  // Every task of the project in the order of creation; NotFound when there is no project.
  tasks(project: string): Promise<readonly Task[]>;
  // Refuse the change with taskError, or record it as actor and answer the task after it.
  change(project: string, actor: Actor, change: TaskChange): Promise<Task>;
  // The session that created the task, or null when no session did or there is no such task.
  creator(project: string, id: string): Promise<string | null>;
}
interface NewTask {
  readonly title: string;
  readonly text?: string;
  readonly kind?: TaskKind;
  readonly parent?: string | null;
  readonly assignee?: string | null;
  readonly step?: string;
  readonly builtFrom?: string | null;
}
export interface TaskShown {
  readonly task: Task;
  readonly children: readonly Task[];
}
export interface TaskListed {
  readonly items: readonly TaskShown[];
}
export function taskError(refusal: TaskRefusal): LodgeError {
  if (refusal.kind === "not-found") return new NotFound(refusal.message);
  if (refusal.kind === "conflict") return new Conflict(refusal.message);
  if (refusal.kind === "forbidden") return new Forbidden(refusal.message);
  return new LodgeError(refusal.message);
}
export class ProjectTasks {
  constructor(
    private readonly port: Tasks,
    private readonly ids: IdSource,
    private readonly project: string,
    private readonly actor: Actor,
    private readonly workflows: Workflows | null = null,
  ) {}
  // The refusal of a free-text step change when the task's kind follows a workflow.
  private async workflowProblem(
    change: TaskChange,
    kind: TaskKind | undefined,
  ): Promise<string | null> {
    if (this.workflows === null || kind === undefined) return null;
    const created = change.change === "created";
    if (created ? change.step === "" : !["step", "done", "reopened"].includes(change.change))
      return null;
    if ((await this.workflows.current(this.project, kind)) === null) return null;
    return created
      ? "this project follows a workflow: a new task starts at its workflow's first step; leave out --step"
      : "this project follows a workflow: use lodge task back or a go";
  }
  private async record(change: TaskChange): Promise<Task> {
    const created = change.change === "created";
    const task = created
      ? change
      : (await this.port.tasks(this.project)).find((t) => t.id === change.id);
    const session = this.actor.kind === "agent" ? this.actor.session : null;
    if (session !== null) {
      const creator = created ? session.id : await this.port.creator(this.project, change.id);
      if (task && !ownTask(this.actor, task, creator))
        throw new Forbidden(
          `a session token writes only to its task ${session.task} and the tasks under it`,
        );
    }
    const problem = await this.workflowProblem(change, task?.kind);
    if (problem !== null) throw new Conflict(problem);
    return this.port.change(this.project, this.actor, change);
  }
  async create(fields: NewTask): Promise<Task> {
    const taken = new Set((await this.port.tasks(this.project)).map((task) => task.id));
    return this.record({
      change: "created",
      id: mintUnused(this.ids, "k", taken),
      title: fields.title,
      text: fields.text ?? "",
      kind: fields.kind ?? TaskKind.TASK,
      parent: fields.parent ?? null,
      assignee: fields.assignee ?? null,
      step: fields.step ?? "",
      builtFrom: fields.builtFrom ?? null,
    });
  }
  async show(id: string): Promise<TaskShown> {
    const tasks = await this.port.tasks(this.project);
    const task = tasks.find((t) => t.id === id);
    if (!task) throw new NotFound(`no task named ${id}`);
    return { task, children: tasks.filter((t) => t.parent === id) };
  }
  async list(): Promise<TaskListed> {
    const tasks = await this.port.tasks(this.project);
    return {
      items: tasks
        .filter((task) => task.parent === null)
        .map((task) => ({ task, children: tasks.filter((t) => t.parent === task.id) })),
    };
  }
  assign(id: string, assignee: string | null): Promise<Task> {
    return this.record({ change: "assigned", id, assignee });
  }
  step(id: string, step: string): Promise<Task> {
    return this.record({ change: "step", id, step });
  }
  done(id: string): Promise<Task> {
    return this.record({ change: "done", id });
  }
  branch(id: string, branch: string): Promise<Task> {
    return this.record({ change: "branch", id, branch });
  }
  builtFrom(id: string, builtFrom: string | null): Promise<Task> {
    return this.record({ change: "built-from", id, builtFrom });
  }
  // where and when are the place and time of the person's words, as for a person's thread message.
  reopen(id: string, reason: string, where: string, when: string | null): Promise<Task> {
    return this.record({ change: "reopened", id, reason, where, when });
  }
}
// The task sent back by a person, the reason their message, written as any of their messages
// is, in the open thread about the task, or else in a new doubt about it.
export async function reopenTask(
  tasks: ProjectTasks,
  lodge: Lodge,
  actor: Actor,
  { id, reason, where, when }: { id: string; reason: string; where: string; when: string | null },
): Promise<Task> {
  const task = await tasks.reopen(id, reason, where, when);
  if (actor.kind !== "person") return task;
  const by = actor.name;
  const open = (await lodge.threads()).items.find((thread) => thread.about === id);
  if (open) await lodge.reply(open.id, by, reason, { where, when });
  else await lodge.ask(id, Raises.DOUBT, by, reason, { where, when });
  return task;
}
