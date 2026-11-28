import { afterEach, expect, test } from "bun:test";
import { world } from "../api/world.ts";
import { agentWorld, FAKE_CLAUDE } from "../runner/agent-world.ts";
import { cleanup } from "../runner/runner-io.ts";
import { result, servedRunner, until } from "./served-runner.ts";

afterEach(cleanup);
const agent = agentWorld();

// Only the real dispatch, hub, socket, daemon, serve, and a pseudo-terminal together show a cloud
// start answered with the ID the fake printed, and a person's reply reaching it as a follow-up.
test("a_cloud_start_is_placed_with_its_cloud_id_and_a_page_reply_goes_to_it_as_a_follow_up", async () => {
  const w = await world();
  const r = await servedRunner(w, agent, [], { cloud: { executable: FAKE_CLAUDE, mode: "" } });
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
  expect(placed).toMatchObject({ kind: "cloud", cloud: "session_01Fake", live: true });
  expect(agent.record().tty).toBe(true);

  const text = "-Please also check the lexer.";
  await result(w.asPerson("page-reply", { project: "work", thread: placed?.thread, text }));
  const relayed = async () =>
    (await w.runners.placements.ofSession("work", launched.session))?.relayed ?? -1;
  await until("relayed", async () => (await relayed()) > (placed?.relayed ?? -1));
  const says = r.toRunner.filter((m) => m.type === "say");
  expect(says).toEqual([
    expect.objectContaining({ session: launched.session, text, cloud: "session_01Fake" }),
  ]);
  expect(agent.record().argv).toEqual([
    "-p",
    "--cloud",
    "session_01Fake",
    "--output-format",
    "json",
    "--",
    `lodge: a message for cloud session ${launched.session} from the task's owner follows.\n${text}`,
  ]);

  process.emit("SIGTERM");
  expect(await r.serving).toBe(0);
  expect(r.logs()).not.toContain(r.token);
  await w.database.close();
});
