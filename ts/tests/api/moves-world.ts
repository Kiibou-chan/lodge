import { handler } from "#api";
import { person, type WorkflowStores } from "#app";
import { SqliteClaims, SqlitePositions, SqliteSettings, SqliteWorkflows } from "#store";
import { created, workflowOf } from "../store/workflow-support.ts";
import { SESSION_COOKIE, world } from "./world.ts";

export async function movesApi() {
  const w = await world(true, false);
  const workflow: WorkflowStores = {
    workflows: new SqliteWorkflows(w.database, w.clock),
    positions: new SqlitePositions(w.database, w.clock),
    claims: new SqliteClaims(w.database, w.clock),
    settings: new SqliteSettings(w.database, w.clock),
  };
  await w.options.tasks.change("work", person("ada"), created("k-parent", "plan"));
  await w.options.tasks.change("work", person("ada"), created("k-ch1d00", "task", "k-parent"));
  const parent = workflowOf("plan", ["children", "sign"]);
  await workflow.workflows.set(
    "work",
    person("ada"),
    "parent",
    {
      ...parent,
      steps: parent.steps.map((s) => ({
        ...s,
        movesOn: s.name === "children" ? { kind: "children-done" } : { kind: "go" },
      })),
    },
    {},
    null,
  );
  const child = workflowOf("task", ["finish"]);
  await workflow.workflows.set(
    "work",
    person("ada"),
    "child",
    { ...child, steps: child.steps.map((s) => ({ ...s, movesOn: { kind: "go" } })) },
    {},
    null,
  );
  const options = { ...w.options, workflow };
  const fetch = handler(options);
  await w.asPerson("projects");
  const call = async (
    operation: string,
    body: Record<string, unknown>,
    asPerson = false,
    serving = fetch,
  ) => {
    const request = w.request(
      operation,
      { project: "work", ...body },
      asPerson ? null : w.issued.secret,
    );
    if (asPerson) {
      request.headers.set("Cookie", SESSION_COOKIE);
      request.headers.set("Origin", "https://lodge.test");
    }
    return JSON.parse(await (await serving(request)).text());
  };
  const relay = () =>
    call("relay", {
      act: "go",
      task: "k-ch1d00",
      person: "ada",
      words: "Go ahead",
      where: "chat",
      when: null,
      payload: { task: "k-ch1d00" },
    });
  return { ...w, options, workflow, call, relay };
}
