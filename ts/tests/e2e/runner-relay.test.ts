import { afterEach, expect, test } from "bun:test";
import { world } from "../api/world.ts";
import { agentWorld, alive } from "../runner/agent-world.ts";
import { cleanup } from "../runner/runner-io.ts";
import { result, servedRunner, until } from "./served-runner.ts";

afterEach(cleanup);
const agent = agentWorld();

// Only the real relay, hub, socket handshake, daemon, and serve together show a person's message
// reaching a running agent and its answer returning, across a dropped and restored link.
test("a_page_reply_reaches_the_running_agent_and_a_reply_written_while_the_link_was_down_goes_once_after_the_welcome", async () => {
  const w = await world();
  const r = await servedRunner(w, agent, ["Parser fixed", "Lexer fixed", "Tests added"]);
  const { session, thread, pid } = await r.launch("Parser fixed");
  const reply = (text: string) =>
    result(w.asPerson("page-reply", { project: "work", thread, text }));
  const inputs = () => agent.record().inputs.join("\n");
  const says = (text: string) => r.toRunner.filter((m) => m.type === "say" && m.text === text);

  await reply("Please fix the lexer too.");
  await until("answered", async () => (await r.thread(thread)).includes("Lexer fixed"));
  expect(says("Please fix the lexer too.")).toHaveLength(1);
  expect(inputs()).toContain("Please fix the lexer too.");

  const before = r.links.length;
  r.links.at(-1)?.b.close(1011, "the server restarted the link");
  await until("offline", () => !r.online());
  await reply("And add tests.");
  expect(says("And add tests.")).toHaveLength(0);
  // Serve reconnects one second after the close.
  r.h.timers.advance(1_000);
  await until("online again", r.online);
  expect(r.links).toHaveLength(before + 1);
  await until("answered again", async () => (await r.thread(thread)).includes("Tests added"));
  expect(says("And add tests.")).toHaveLength(1);
  expect(says("Please fix the lexer too.")).toHaveLength(1);
  expect(inputs().split("And add tests.")).toHaveLength(2);
  expect(inputs().split("Please fix the lexer too.")).toHaveLength(2);

  await result(w.asPerson("session-stop", { project: "work", session }));
  await until("stopped", async () => !alive(pid));
  await until("exited", async () => (await r.live(session)) === false);
  process.emit("SIGTERM");
  expect(await r.serving).toBe(0);
  expect(r.spawned()).toContain(pid);
  expect(r.spawned().filter(alive)).toEqual([]);
  expect(r.logs()).not.toContain(r.token);
  await w.database.close();
});
