import { expect, test } from "bun:test";
import { person } from "#app";
import { failure, LAPTOP, result, runnerWorld } from "./runner-world.ts";

type Started = { kind: "started"; session: string; machine: string; cloud: string | null };

test("the_person_reads_a_task_and_launches_it_on_her_runner_with_its_brief", async () => {
  const w = await runnerWorld();
  await w.connect();
  const read = await result<{ seen: number; brief: string }>(
    w.call("launch-read", { project: "work", task: w.task }),
  );
  expect(read.seen).toBeGreaterThan(0);
  expect(read.brief).toContain(`${w.task} · open · task`);
  const launched = await result<Started>(
    w.call("session-launch", {
      project: "work",
      task: w.task,
      agent: "claude-code",
      subject: null,
      seen: read.seen,
    }),
  );
  expect(launched).toEqual({
    kind: "started",
    session: expect.stringMatching(/^r-/u),
    machine: LAPTOP,
    cloud: null,
  });
  const start = w.received.find((m) => m.type === "start");
  expect(start).toMatchObject({ session: launched.session, task: w.task, brief: read.brief });
  await w.database.close();
});
test("a_launch_after_the_task_changed_since_it_was_read_is_refused", async () => {
  const w = await runnerWorld();
  await w.connect();
  const { seen } = await result<{ seen: number }>(
    w.call("launch-read", { project: "work", task: w.task }),
  );
  await result(w.call("task-step", { project: "work", id: w.task, step: "parsing" }));
  const answer = await result(
    w.call("session-launch", { project: "work", task: w.task, agent: "codex", seen }),
  );
  expect(answer).toEqual({
    kind: "refused",
    why: `${w.task} changed after you read it; read it again`,
  });
  expect(w.received.filter((m) => m.type === "start")).toHaveLength(0);
  await w.database.close();
});
test("a_person_launch_without_seen_is_refused_with_what_to_send", async () => {
  const w = await runnerWorld();
  await w.connect();
  expect(
    await failure(w.call("session-launch", { project: "work", task: w.task, agent: "codex" })),
  ).toEqual({
    status: 400,
    error: {
      kind: "usage",
      message: "a launch names the last event of the task you read, as a whole number",
    },
  });
  await w.database.close();
});
test("sessions_lists_the_launched_session_and_session_stop_stops_it", async () => {
  const w = await runnerWorld();
  await w.connect();
  const { session } = await result<Started>(w.launch());
  const thread = (await w.runners.placements.ofSession("work", session))?.thread;
  expect(await result(w.call("sessions", { project: "work" }))).toEqual({
    starts: "at-once",
    sessions: [
      {
        session,
        task: w.task,
        agent: "claude-code",
        machine: LAPTOP,
        thread,
        // The fake runner's machine is not registered, so it is no one's.
        mine: false,
        starter: "person",
        depth: 0,
        live: true,
        whyEnded: null,
      },
    ],
  });
  expect(await result(w.call("session-stop", { project: "work", session }))).toEqual([session]);
  expect(w.received.at(-1)).toEqual({ type: "stop", session });
  const {
    sessions: [listed],
  } = await result<{ sessions: { live: boolean }[] }>(w.call("sessions", { project: "work" }));
  expect(listed?.live).toBe(false);
  await w.database.close();
});
test("a_start_that_waited_for_a_runner_is_launched_by_start_accept", async () => {
  const w = await runnerWorld();
  const waiting = await result<{ kind: string; item: string; reason: string }>(w.launch());
  expect(waiting).toEqual({ kind: "waiting", item: expect.any(String), reason: "no-runner" });
  await w.connect();
  const { seen } = await result<{ seen: number }>(
    w.call("launch-read", { project: "work", task: w.task }),
  );
  const accepted = await result<Started>(
    w.call("start-accept", { project: "work", item: waiting.item, seen }),
  );
  expect(accepted).toMatchObject({ kind: "started", machine: LAPTOP });
  expect(await w.options.startItems.open("work")).toHaveLength(0);
  await w.database.close();
});
test("starts_set_records_her_choice_and_moves_no_head", async () => {
  const w = await runnerWorld();
  const head = async () =>
    (
      await w.database.db
        .selectFrom("heads")
        .select("rev")
        .where("project", "=", "work")
        .executeTakeFirst()
    )?.rev;
  const before = await head();
  expect(await result(w.call("starts-set", { project: "work", value: "held" }))).toBeNull();
  expect(await w.runners.starts.get("work")).toBe("held");
  expect(await head()).toBe(before);
  expect(await failure(w.call("starts-set", { project: "work", value: "later" }))).toEqual({
    status: 400,
    error: { kind: "usage", message: "starts-set: value must be at-once or held" },
  });
  await w.database.close();
});
test("machines_online_lists_her_runner_with_the_sessions_it_holds", async () => {
  const w = await runnerWorld();
  expect(await result(w.call("machines-online"))).toEqual([]);
  await w.connect();
  await result(w.launch());
  expect(await result(w.call("machines-online"))).toEqual([
    {
      id: LAPTOP,
      person: "ada",
      label: "desk",
      live: 1,
      agents: { "claude-code": "default", cloud: "" },
    },
  ]);
  await w.database.close();
});
type Targets = { task: string; item: string; session: string };
const PERSON_ONLY = [
  ["launch-read", (t: Targets) => ({ project: "work", task: t.task })],
  ["session-stop", (t: Targets) => ({ project: "work", session: t.session })],
  ["start-accept", (t: Targets) => ({ project: "work", item: t.item, seen: 1_000_000 })],
  ["starts-set", () => ({ project: "work", value: "held" })],
  ["sessions", () => ({ project: "work" })],
  ["machines-online", () => ({})],
] as const;
// A start waiting for her runner, then her runner online with a live session of hers.
async function targeted() {
  const w = await runnerWorld();
  const { item } = await result<{ item: string }>(w.launch());
  await w.connect();
  const { session } = await result<Started>(w.launch());
  const sent = w.received.length;
  // Nothing was started, stopped, or changed since the targets were made.
  async function untouched() {
    expect(w.received.slice(sent)).toEqual([]);
    expect((await w.options.startItems.open("work")).map((i) => i.id)).toContain(item);
    expect((await w.runners.placements.ofSession("work", session))?.live).toBe(true);
    expect(await w.runners.starts.get("work")).toBe("at-once");
  }
  return { w, targets: { task: w.task, item, session }, untouched };
}
test.each(PERSON_ONLY)("%s_refuses_an_agent_token", async (op, body) => {
  const { w, targets, untouched } = await targeted();
  expect(await failure(w.fetch(w.request(op, body(targets))))).toEqual({
    status: 403,
    error: { kind: "forbidden", message: `only the signed-in person may ${op}` },
  });
  await untouched();
  await w.database.close();
});
test.each([
  ...PERSON_ONLY,
  [
    "session-launch",
    (t: Targets) => ({ project: "work", task: t.task, agent: "codex", seen: 1_000_000 }),
  ],
] as const)("%s_refuses_a_request_from_another_origin", async (op, body) => {
  const { w, targets, untouched } = await targeted();
  const request = w.request(op, body(targets), null);
  request.headers.set("Cookie", "lodge_session=synthetic-session");
  request.headers.set("Origin", "https://other.test");
  expect(await failure(w.fetch(request))).toEqual({
    status: 403,
    error: { kind: "forbidden", message: "the request does not come from this server's page" },
  });
  await untouched();
  await w.database.close();
});
test.each([
  ...PERSON_ONLY.filter(([op]) => op !== "machines-online"),
  ["session-launch", (t: Targets) => ({ project: "work", task: t.task, agent: "codex", seen: 1 })],
] as const)("%s_refuses_a_project_she_is_not_a_member_of", async (op, body) => {
  const w = await runnerWorld();
  await w.projects.create("elsewhere", "bea");
  const { id } = await w.options.tasks.change("elsewhere", person("bea"), {
    change: "created",
    id: "k-bea000",
    title: "Theirs",
    text: "",
    kind: "task",
    parent: null,
    assignee: "bea",
    step: "",
    builtFrom: null,
  });
  const targets = { task: id, item: "1", session: "r-000000" };
  expect(await failure(w.call(op, { ...body(targets), project: "elsewhere" }))).toEqual({
    status: 403,
    error: { kind: "forbidden", message: "ada is not a member of project elsewhere" },
  });
  expect(await w.runners.starts.get("elsewhere")).toBe("at-once");
  await w.database.close();
});
test.each([
  ["ada", true],
  ["bea", false],
] as const)("sessions_marks_a_session_on_a_machine_registered_to_%s_mine_%p", async (who, mine) => {
  const w = await runnerWorld();
  await w.register(LAPTOP, who);
  await w.connect();
  const { session } = await result<Started>(w.launch());
  const { sessions } = await result<{ sessions: { session: string; mine: boolean }[] }>(
    w.call("sessions", { project: "work" }),
  );
  expect(sessions).toEqual([expect.objectContaining({ session, mine })]);
  await w.database.close();
});
