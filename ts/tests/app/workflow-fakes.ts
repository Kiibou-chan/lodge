import { actorText, LodgeError, type Workflows, type Writer } from "#app";
import type { StoredWorkflow, TaskKind, Workflow } from "#core";

export class MemoryWorkflows implements Workflows {
  private rows: StoredWorkflow[] = [];
  // This fixture has no tasks or positions to validate.
  async preview() {}
  async current(project: string, kind: TaskKind) {
    return (await this.history(project, kind)).at(-1) ?? null;
  }
  async history(project: string, kind: TaskKind) {
    return this.rows.filter((r) => r.project === project && r.workflow.kind === kind);
  }
  async set(project: string, writer: Writer, text: string, workflow: Workflow) {
    const row = {
      project,
      version: this.rows.length + 1,
      text,
      workflow,
      by: actorText(writer),
      at: "2026-10-29T09:30:00+01:00",
    };
    this.rows.push(row);
    return row;
  }
  async adoptMany(
    project: string,
    writer: Writer,
    documents: readonly { readonly text: string; readonly workflow: Workflow }[],
  ) {
    for (const d of documents)
      if (await this.current(project, d.workflow.kind))
        throw new LodgeError(`the ${d.workflow.kind} workflow is already adopted`);
    return Promise.all(documents.map((d) => this.set(project, writer, d.text, d.workflow)));
  }
}
