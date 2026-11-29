import { handler, withRunners } from "#api";
import { person } from "#app";
import { frame, parseToRunner, type Start, type StartRules } from "#core";
import { runnerStores } from "#store";
import { movesApi } from "../api/moves-world.ts";
import { linkPair } from "../core/link-pair.ts";
import { moveOf, workflowOf } from "../store/workflow-support.ts";

const ADA = person("ada");
export const TASK = "k-ch1d00";
export async function startServer(
  starts: "lodge" | "suggest" | "hand" = "lodge",
  bounds: Partial<StartRules> = {},
) {
  const w = await movesApi();
  await w.options.tasks.change("work", ADA, { change: "assigned", id: TASK, assignee: "ada" });
  const flow = workflowOf("task", ["build", "review", "fix"]);
  await w.workflow.workflows.set(
    "work",
    ADA,
    "flow",
    {
      ...flow,
      start: { ...flow.start, mayStartRoles: { builder: ["reviewer"] }, ...bounds },
      steps: flow.steps.map((s) => ({
        ...s,
        acts: { kind: "agent", role: s.name === "review" ? "reviewer" : "builder" },
        starts: s.name === "review" ? starts : "hand",
        movesOn: { kind: "go" },
      })),
    },
    { finish: "build" },
    null,
  );
  const options = withRunners(w.options, {
    ...runnerStores(w.database, w.clock),
    timers: w.timers,
  });
  const available = options.runners;
  if (!available) throw new Error("missing runners");
  const runners = available;
  const fetch = handler(options);
  const received: Start[] = [];
  const pair = linkPair();
  async function connect(agents = { "claude-code": "default" }) {
    pair.a.join(
      runners.hub.attach(
        { id: "m-3m8qk2", person: "ada", label: "desk", live: 0, agents },
        pair.a,
        async () => true,
      ),
    );
    pair.b.join({
      message(text) {
        const parsed = parseToRunner(text);
        if (parsed.kind !== "parsed") throw new Error(parsed.why);
        if (parsed.message.type !== "start") return;
        received.push(parsed.message);
        pair.b.send(
          frame({
            type: "started",
            session: parsed.message.session,
            mode: parsed.message.mode,
            cloud: null,
          }),
        );
      },
      closed() {},
    });
    pair.b.send(frame({ type: "hello", version: "0.3.0", live: [], agents, key: "a".repeat(64) }));
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  const call = (op: string, body: Record<string, unknown>, person = true) =>
    w.call(op, body, person, fetch);
  const move = () => call("go", { task: TASK });
  const launch = (step: string | null) =>
    runners.dispatch.launch(ADA, {
      project: "work",
      task: TASK,
      agent: "claude-code",
      subject: null,
      seen: Number.MAX_SAFE_INTEGER,
      step,
    });
  const moveParent = () =>
    w.workflow.positions.move("work", ADA, moveOf("k-parent", "children", "sign"), null, null);
  return { ...w, options, runners, received, connect, call, move, launch, moveParent };
}
