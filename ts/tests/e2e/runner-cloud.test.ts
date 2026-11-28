import { afterEach, expect, spyOn, test } from "bun:test";
import { rmSync, writeFileSync } from "node:fs";
import { hookSender } from "#cli";
import { report } from "#hook";
import { world } from "../api/world.ts";
import { agentWorld, FAKE_CLAUDE } from "../runner/agent-world.ts";
import { cleanup } from "../runner/runner-io.ts";
import { result, servedRunner, until } from "./served-runner.ts";

afterEach(cleanup);
const agent = agentWorld();
// The back-off before a failed follow-up's one retry.
const RETRY_AFTER = 10_000;
const CLOUD = "session_01Fake";

// Only the real dispatch, hub, socket, daemon, serve, hook, and a pseudo-terminal together show a
// cloud start answered with the ID the fake printed, a person's reply reaching it as a follow-up,
// the cloud session's reply landing in its thread, and a declined follow-up sent again after it.
test("a_cloud_session_takes_follow_ups_its_reply_lands_in_its_thread_and_a_declined_follow_up_goes_after_the_reply", async () => {
  const w = await world();
  const failing = `${agent.folder()}/follow-ups-fail`;
  const r = await servedRunner(
    w,
    agent,
    [],
    { cloud: { executable: FAKE_CLAUDE, mode: "" } },
    { followUpFailsWhile: failing },
  );
  const read = await result<{ seen: number }>(
    w.asPerson("launch-read", { project: "work", task: r.task }),
  );
  const launched = await result<{ kind: string; session: string }>(
    w.asPerson("session-launch", {
      project: "work",
      task: r.task,
      agent: "cloud",
      subject: null,
      seen: read.seen,
    }),
  );
  expect(launched).toMatchObject({ kind: "started" });
  const placed = await w.runners.placements.ofSession("work", launched.session);
  expect(placed).toMatchObject({ kind: "cloud", cloud: CLOUD, live: true });
  expect(agent.record().tty).toBe(true);
  const thread = placed?.thread ?? "";
  const relayed = async () =>
    (await w.runners.placements.ofSession("work", launched.session))?.relayed ?? -1;
  const says = () => r.toRunner.flatMap((m) => (m.type === "say" ? [m] : []));
  const answers = (type: string) => r.fromRunner.filter((m) => m.type === type);
  const followUp = (text: string) => [
    "-p",
    "--cloud",
    CLOUD,
    "--output-format",
    "json",
    "--",
    `lodge: a message for cloud session ${launched.session} from the task's owner follows.\n${text}`,
  ];

  const first = "-Please also check the lexer.";
  await result(w.asPerson("page-reply", { project: "work", thread, text: first }));
  await until("relayed", async () => (await relayed()) > (placed?.relayed ?? -1));
  expect(says()).toEqual([
    expect.objectContaining({ session: launched.session, text: first, cloud: CLOUD }),
  ]);
  expect(agent.record().argv).toEqual(followUp(first));
  const afterFirst = await relayed();

  writeFileSync(failing, "");
  const after = spyOn(r.h.timers, "after");
  const second = "And the parser's error lines.";
  await result(w.asPerson("page-reply", { project: "work", thread, text: second }));
  await until("spawned", () => r.spawned().length === 3);
  await r.exited();
  await until("backing off", () => after.mock.calls.some(([ms]) => ms === RETRY_AFTER));
  r.h.timers.advance(RETRY_AFTER);
  await until("respawned", () => r.spawned().length === 4);
  await r.exited();
  await until("declined", () => answers("declined").length === 1);
  after.mockRestore();
  expect(r.spawned()).toHaveLength(4);
  expect(await relayed()).toBe(afterFirst);
  rmSync(failing);

  const env = { LODGE_SERVER: "https://lodge.test/work", CLAUDE_CODE_REMOTE: "true" };
  // The cloud environment adds the project token to the hook's requests on the way out.
  const send = hookSender({
    fetch: (request) => {
      const withSecret = new Request(request);
      withSecret.headers.set("Authorization", `Bearer ${w.issued.secret}`);
      return w.fetch(withSecret);
    },
    version: "0.3.0",
    env,
  });
  const stop = {
    session_id: CLOUD,
    transcript_path: "/synthetic/transcripts/cloud.jsonl",
    cwd: "/synthetic/project",
    hook_event_name: "Stop",
    stop_hook_active: false,
    last_assistant_message: "Made-up answer: the lexer is fine.",
  };
  await report(stop, { env, transcripts: async () => null, send });
  await until("answered", async () => (await relayed()) > afterFirst);
  expect(await r.thread(thread)).toContain("Made-up answer: the lexer is fine.");
  expect(says().map((m) => m.text)).toEqual([first, second, second]);
  expect(agent.record().argv).toEqual(followUp(second));
  expect(answers("relayed")).toHaveLength(2);

  process.emit("SIGTERM");
  expect(await r.serving).toBe(0);
  expect(r.logs()).not.toContain(r.token);
  await w.database.close();
});
