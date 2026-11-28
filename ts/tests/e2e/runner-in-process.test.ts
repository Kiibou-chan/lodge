import { afterEach, expect, type Mock, test } from "bun:test";
import { runnerSocket, type SocketData } from "#api";
import { readConfig, runnerCommand, serveRunner, type websocketLink, writeConfig } from "#runner";
import { world } from "../api/world.ts";
import { linkPair } from "../core/link-pair.ts";
import { agentWorld, alive, FAKE_CLAUDE } from "../runner/agent-world.ts";
import { cleanup, harness } from "../runner/runner-io.ts";

afterEach(cleanup);
const agent = agentWorld();
const SERVER = "https://lodge.test";

async function result<T>(response: Response | Promise<Response>): Promise<T> {
  const body = (await (await response).json()) as { result?: T; error?: unknown };
  if (body.result === undefined) throw new Error(`no result: ${JSON.stringify(body.error)}`);
  return body.result;
}
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
async function until(what: string, done: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 2_000; i++) {
    if (await done()) return;
    await turn();
  }
  throw new Error(`never ${what}`);
}

// Only the real hub, socket handshake, and daemon together show a session going from launch to
// stop with the runner's own code on both sides of the link.
test("a_session_launched_on_the_page_runs_on_the_served_runner_replies_and_stops", async () => {
  const w = await world();
  const task = (
    await result<{ id: string }>(
      w.asPerson("task-new", { project: "work", title: "Fix the parser", assignee: "ada" }),
    )
  ).id;
  const { code } = await result<{ code: string }>(w.asPerson("machine-code", { label: "desk" }));
  const folder = agent.folder();
  const h = harness(
    (request) => w.fetch(request),
    async () => ({ server: SERVER, project: "work" }),
    `${code}\n`,
  );
  const io = {
    ...h.io,
    version: w.options.version,
    env: { ...h.io.env, HOME: h.home, ...agent.env({ replies: ["The parser is fixed"] }) },
  };
  expect(await runnerCommand(["register", SERVER], io)).toBe(0);
  writeConfig(h.config, {
    ...readConfig(h.config),
    agents: { "claude-code": { executable: FAKE_CLAUDE, mode: "default" } },
  });
  expect(await runnerCommand(["add-project", "work", folder], io)).toBe(0);
  const { machine, token } = readConfig(h.config);

  const serverLog: string[] = [];
  const socket = runnerSocket({
    hub: w.runners.hub,
    accounts: w.accounts,
    random: (bytes) => crypto.getRandomValues(new Uint8Array(bytes)),
    timers: w.timers,
    version: w.options.version,
    log: (line) => serverLog.push(line),
  });
  const urls: string[] = [];
  const open: typeof websocketLink = (url, id, nonce, events) => {
    urls.push(url);
    const pair = linkPair();
    const data: SocketData = { machine: id, nonce };
    pair.b.join({
      message: (text) => socket.message(data, text),
      closed: (closeCode, reason) => socket.close(data, closeCode, reason),
    });
    pair.a.join(events);
    socket.opened(data, pair.b);
    return pair.a;
  };
  const serving = serveRunner(io, open);
  await until("online", () => w.runners.hub.online("ada").some((m) => m.id === machine));
  expect(urls).toEqual(["wss://lodge.test/api/v1/runner"]);

  // Launches a session as the page does and waits for its reply in its thread.
  const launch = async () => {
    const read = await result<{ seen: number }>(
      w.asPerson("launch-read", { project: "work", task }),
    );
    const launched = await result<{ kind: string; session: string }>(
      w.asPerson("session-launch", {
        project: "work",
        task,
        agent: "claude-code",
        subject: null,
        seen: read.seen,
      }),
    );
    expect(launched).toMatchObject({ kind: "started" });
    const placed = await w.runners.placements.ofSession("work", launched.session);
    const thread = async () =>
      JSON.stringify(await result(w.asPerson("thread", { project: "work", ref: placed?.thread })));
    await until("replied", async () => (await thread()).includes("The parser is fixed"));
    const { pid } = agent.record();
    expect(alive(pid)).toBe(true);
    return { session: launched.session, pid };
  };
  const live = async (session: string) =>
    (await w.runners.placements.ofSession("work", session))?.live;

  const first = await launch();
  await result(w.asPerson("session-stop", { project: "work", session: first.session }));
  await until("stopped", async () => !alive(first.pid));
  await until("exited", async () => (await live(first.session)) === false);

  // The runner keeps a session for up to a second's drain of its replies after it exits.
  await until("ended on the runner", () => {
    h.timers.advance(100);
    return h.lines.some((l) => l.startsWith(`err: end ${first.session}`));
  });
  // SIGTERM with a session still running: serve itself ends its group.
  const second = await launch();
  process.emit("SIGTERM");
  expect(await serving).toBe(0);
  expect(alive(second.pid)).toBe(false);
  expect(h.lines.filter((l) => l.startsWith(`err: end ${second.session} `))).toHaveLength(1);

  const spawned = (Bun.spawn as unknown as Mock<typeof Bun.spawn>).mock.results;
  const pids = spawned.flatMap((r) => (r.type === "return" ? [r.value.pid] : []));
  expect(pids).toEqual(expect.arrayContaining([first.pid, second.pid]));
  expect(pids.filter(alive)).toEqual([]);
  const logs = JSON.stringify([h.lines, serverLog, w.logs]);
  expect(logs).not.toContain(token);
  expect(logs).not.toContain("Fix the parser");
  await w.database.close();
});
