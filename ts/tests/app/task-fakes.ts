import { type Actor, actorText, NotFound, type Tasks, taskError } from "#app";
import { changedTask, type Task, type TaskChange, taskRefusal } from "#core";

export class MemoryTasks implements Tasks {
  readonly changes: { project: string; actor: string; change: TaskChange }[] = [];
  private readonly held = new Map<string, Map<string, Task>>();
  private readonly creators = new Map<string, string>();
  constructor(
    private readonly people: ReadonlyMap<string, ReadonlySet<string>> = new Map([
      ["work", new Set(["ada"])],
    ]),
  ) {}
  private of(project: string): Map<string, Task> {
    const people = this.people.get(project);
    if (!people) throw new NotFound(`no project named ${project}`);
    const tasks = this.held.get(project) ?? new Map<string, Task>();
    this.held.set(project, tasks);
    return tasks;
  }
  async tasks(project: string): Promise<readonly Task[]> {
    return [...this.of(project).values()];
  }
  async creator(project: string, id: string): Promise<string | null> {
    return this.creators.get(`${project} ${id}`) ?? null;
  }
  async change(project: string, actor: Actor, change: TaskChange): Promise<Task> {
    const tasks = this.of(project);
    const refusal = taskRefusal(
      tasks,
      this.people.get(project) ?? new Set(),
      change,
      actor.kind === "person" ? "person" : "agent",
    );
    if (refusal) throw taskError(refusal);
    const task = changedTask(
      tasks.get(change.id),
      change,
      "2026-10-29T09:30:00+01:00",
      actorText(actor),
    );
    tasks.set(task.id, task);
    if (change.change === "created" && actor.kind === "agent" && actor.session)
      this.creators.set(`${project} ${task.id}`, actor.session.id);
    this.changes.push({ project, actor: actorText(actor), change });
    return task;
  }
}
