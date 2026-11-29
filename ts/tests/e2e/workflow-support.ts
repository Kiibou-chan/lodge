import { handler } from "#api";
import { SqliteClaims, SqlitePositions, SqliteSettings, SqliteWorkflows } from "#store";
import { SESSION_COOKIE, world } from "../api/world.ts";

export async function workflowServer() {
  const w = await world();
  const workflow = {
    workflows: new SqliteWorkflows(w.database, w.clock),
    positions: new SqlitePositions(w.database, w.clock),
    claims: new SqliteClaims(w.database, w.clock),
    settings: new SqliteSettings(w.database, w.clock),
  };
  const fetch = handler({ ...w.options, workflow });
  await w.asPerson("projects");
  async function call(op: string, body: Record<string, unknown> = {}, person = false) {
    const r = w.request(op, { project: "work", ...body }, person ? null : undefined);
    if (person) {
      r.headers.set("Cookie", SESSION_COOKIE);
      r.headers.set("Origin", "https://lodge.test");
    }
    const response = await fetch(r);
    return { status: response.status, ...JSON.parse(await response.text()) };
  }
  const relay = (act: string, payload: unknown) =>
    call("relay", {
      act,
      payload,
      person: "ada",
      task: null,
      words: "Please do this.",
      where: "chat",
      when: null,
    });
  return { ...w, workflow, call, relay, fetchWorkflow: fetch };
}
