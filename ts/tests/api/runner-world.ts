import { type OnlineMachine, stampOf } from "#app";
import { type FromRunner, frame, parseToRunner, type Start, type ToRunner } from "#core";
import { linkPair } from "../core/link-pair.ts";
import { signed } from "./signed.ts";

export const LAPTOP = "m-3m8qk2";
export const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
export async function result<T>(response: Response | Promise<Response>): Promise<T> {
  const body = (await (await response).json()) as { result?: T; error?: unknown };
  if (body.result === undefined) throw new Error(`no result: ${JSON.stringify(body.error)}`);
  return body.result;
}
export async function failure(response: Response | Promise<Response>) {
  const r = await response;
  return { status: r.status, error: ((await r.json()) as { error: unknown }).error };
}

// A signed-in person, an open task assigned to her, and a fake runner of hers to connect.
export async function runnerWorld() {
  const w = await signed();
  const task = (
    await result<{ id: string }>(
      w.call("task-new", { project: "work", title: "Fix the parser", assignee: "ada" }),
    )
  ).id;
  // Answers each start frame as `answer` says; null leaves it unanswered.
  let answer: (start: Start) => FromRunner | null = (start) => ({
    type: "started",
    session: start.session,
    mode: start.mode,
    cloud: start.agent === "cloud" ? "session_01abc" : null,
  });
  const received: ToRunner[] = [];
  const pair = linkPair();
  async function connect(
    agents: OnlineMachine["agents"] = { "claude-code": "default", cloud: "" },
    id = LAPTOP,
  ) {
    const machine: OnlineMachine = { id, person: "ada", label: "desk", live: 0, agents };
    pair.a.join(w.runners.hub.attach(machine, pair.a, async () => true));
    pair.b.join({
      message(text) {
        const parsed = parseToRunner(text);
        if (parsed.kind !== "parsed") throw new Error(parsed.why);
        received.push(parsed.message);
        if (parsed.message.type !== "start") return;
        const reply = answer(parsed.message);
        if (reply) pair.b.send(frame(reply));
      },
      closed() {},
    });
    send({ type: "hello", version: "0.3.0", live: [], agents, key: "a".repeat(64) });
    await flush();
  }
  function send(message: FromRunner) {
    pair.b.send(frame(message));
  }
  // Reads what the launch form shows, then launches with what was read.
  async function launch(agent = "claude-code", on = task) {
    const read = await result<{ seen: number; brief: string }>(
      w.call("launch-read", { project: "work", task: on }),
    );
    return w.call("session-launch", {
      project: "work",
      task: on,
      agent,
      subject: null,
      seen: read.seen,
    });
  }
  // Registers machine id to who, as `lodge runner register` leaves it.
  async function register(id: string, who: string) {
    const now = stampOf(w.clock.now());
    await w.accounts.issueMachineCode(`hash-${id}`, "desk", "2999-01-01T00:00:00+00:00");
    await w.accounts.spendMachineCode(`hash-${id}`, now, () => ({
      machine: { id, person: who, label: "desk", registered: now, revoked: null },
      keys: { server: "s", check: "c" },
    }));
  }
  return {
    ...w,
    task,
    received,
    connect,
    register,
    send,
    launch,
    // The close of the runner's link, null while it is open.
    closed: () => pair.closed,
    answerWith(next: (start: Start) => FromRunner | null) {
      answer = next;
    },
  };
}
