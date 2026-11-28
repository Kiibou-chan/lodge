import type { StartClose, StartItem, StartItems } from "#app";
import type { AgentKind } from "#core";

export class MemoryStartItems implements StartItems {
  readonly items: (StartItem & { project: string; closed: StartClose | null })[] = [];
  private next = 1;
  private add(project: string, item: Omit<StartItem, "id" | "at">): string {
    const id = String(this.next++);
    this.items.push({ ...item, id, at: "2026-10-29T09:30:00+01:00", project, closed: null });
    return id;
  }
  async wait(
    project: string,
    item: Omit<StartItem, "id" | "kind" | "session" | "at">,
  ): Promise<string> {
    return this.add(project, { ...item, kind: "start", session: null });
  }
  async flag(
    project: string,
    task: string,
    agent: AgentKind,
    starter: string,
    root: string,
    session: string,
  ): Promise<string> {
    return this.add(project, {
      kind: "started",
      task,
      agent,
      starter,
      root,
      session,
      reason: null,
    });
  }
  async close(project: string, id: string, how: StartClose): Promise<boolean> {
    const item = this.items.find((i) => i.project === project && i.id === id && !i.closed);
    if (!item) return false;
    item.closed = how;
    return true;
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
