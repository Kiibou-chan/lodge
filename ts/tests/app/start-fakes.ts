import {
  Conflict,
  NotFound,
  type StartClose,
  type StartFields,
  type StartItem,
  type StartItems,
  type StartRequest,
  startFields,
} from "#app";
import type { AgentKind, Task } from "#core";

// Start items in memory, checking the fields as the SQLite store does.
export class MemoryStartItems implements StartItems {
  readonly items: (StartItem & { project: string; closed: StartClose | null })[] = [];
  private next = 1;
  constructor(private readonly tasks: { tasks(project: string): Promise<readonly Task[]> }) {}
  private async add(project: string, kind: StartItem["kind"], given: StartFields) {
    const fields = startFields(kind, given);
    const task = (await this.tasks.tasks(project)).find((t) => t.id === fields.task);
    if (!task) throw new NotFound(`no task named ${fields.task}`);
    if (task.assignee === null) throw new Conflict(`${fields.task} has no assignee`);
    const id = String(this.next++);
    const at = "2026-10-29T09:30:00+01:00";
    this.items.push({ ...fields, kind, id, person: task.assignee, at, project, closed: null });
    return id;
  }
  wait(project: string, start: StartRequest): Promise<string> {
    return this.add(project, "start", { ...start, session: null });
  }
  flag(
    project: string,
    task: string,
    agent: AgentKind,
    starter: string,
    root: string,
    session: string,
    step: Pick<StartFields, "step" | "role"> = {},
  ): Promise<string> {
    const fields = { task, agent, starter, root, session, reason: null, ...step };
    return this.add(project, "started", fields);
  }
  async close(project: string, id: string, how: StartClose): Promise<boolean> {
    const item = this.items.find((i) => i.project === project && i.id === id && !i.closed);
    if (!item) return false;
    item.closed = how;
    return true;
  }
  async dismissed(project: string, task: string, step: string, entry: number): Promise<boolean> {
    return this.items.some(
      (i) =>
        i.project === project &&
        i.task === task &&
        i.step === step &&
        i.entry === entry &&
        i.kind === "start" &&
        i.closed === "dismissed",
    );
  }
  async open(project: string): Promise<readonly StartItem[]> {
    return this.items
      .filter((i) => i.project === project && !i.closed)
      .map(({ project: _project, closed: _closed, ...item }) => item);
  }
  async byStarter(project: string, starter: string): Promise<readonly StartItem[]> {
    return (await this.open(project)).filter((i) => i.starter === starter);
  }
}
