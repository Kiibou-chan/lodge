import { expect, type Mock } from "bun:test";
import { runnerSocket, type SocketData } from "#api";
import { type FromRunner, type Link, parseFromRunner, parseToRunner, type ToRunner } from "#core";
import { readConfig, runnerCommand, serveRunner, type websocketLink, writeConfig } from "#runner";
import type { world } from "../api/world.ts";
import { type LinkPair, linkPair } from "../core/link-pair.ts";
import { type agentWorld, alive, FAKE_CLAUDE } from "../runner/agent-world.ts";
import { harness } from "../runner/runner-io.ts";

type World = Awaited<ReturnType<typeof world>>;
const SERVER = "https://lodge.test";

export async function result<T>(response: Response | Promise<Response>): Promise<T> {
  const body = (await (await response).json()) as { result?: T; error?: unknown };
  if (body.result === undefined) throw new Error(`no result: ${JSON.stringify(body.error)}`);
  return body.result;
}
const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
// Turns of the event loop, not time: a fake agent process's start and exit take a few thousand.
export async function until(what: string, done: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 20_000; i++) {
    if (await done()) return;
    await turn();
  }
  throw new Error(`never ${what}`);
}

// A task assigned to ada, her machine registered through the runner's own command with the fake
// claude, and `lodge runner serve` linked to the world's real hub through in-memory link pairs;
// `agents` adds to the config's claude-code, and `script` to the fake's script.
export async function servedRunner(
  w: World,
  agent: ReturnType<typeof agentWorld>,
  replies: readonly string[],
  agents: object = {},
  script: object = {},
) {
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
    env: { ...h.io.env, HOME: h.home, ...agent.env({ replies, ...script }) },
  };
  expect(await runnerCommand(["register", SERVER], io)).toBe(0);
  writeConfig(h.config, {
    ...readConfig(h.config),
    agents: { "claude-code": { executable: FAKE_CLAUDE, mode: "default" }, ...agents },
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
  const links: LinkPair[] = [];
  // Every frame the server sent to the runner, over every link.
  const toRunner: ToRunner[] = [];
  // Every frame the runner sent to the server, over every link.
  const fromRunner: FromRunner[] = [];
  const open: typeof websocketLink = (url, id, nonce, events) => {
    urls.push(url);
    const pair = linkPair();
    links.push(pair);
    const data: SocketData = { machine: id, nonce };
    const server: Link = {
      send(text) {
        const parsed = parseToRunner(text);
        if (parsed.kind === "parsed") toRunner.push(parsed.message);
        return pair.b.send(text);
      },
      close: (closeCode, reason) => pair.b.close(closeCode, reason),
    };
    pair.b.join({
      message: (text) => {
        const parsed = parseFromRunner(text);
        if (parsed.kind === "parsed") fromRunner.push(parsed.message);
        socket.message(data, text);
      },
      closed: (closeCode, reason) => socket.close(data, closeCode, reason),
    });
    pair.a.join(events);
    socket.opened(data, server);
    return pair.a;
  };
  const serving = serveRunner(io, open);
  const online = () => w.runners.hub.online("ada").some((m) => m.id === machine);
  await until("online", online);

  const thread = async (ref: string) =>
    JSON.stringify(await result(w.asPerson("thread", { project: "work", ref })));
  // Launches a session as the page does and waits for its first reply in its thread.
  const launch = async (reply: string) => {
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
    const ref = placed?.thread ?? "";
    await until("replied", async () => (await thread(ref)).includes(reply));
    const { pid } = agent.record();
    expect(alive(pid)).toBe(true);
    return { session: launched.session, thread: ref, pid };
  };
  const live = async (session: string) =>
    (await w.runners.placements.ofSession("work", session))?.live;
  // Every pid the runner spawned, by the spawner's record.
  const spawned = () =>
    (Bun.spawn as unknown as Mock<typeof Bun.spawn>).mock.results.flatMap((r) =>
      r.type === "return" ? [r.value.pid] : [],
    );
  // Every process the runner spawned, once each has exited.
  const exited = () =>
    Promise.all(
      (Bun.spawn as unknown as Mock<typeof Bun.spawn>).mock.results.flatMap((r) =>
        r.type === "return" ? [r.value.exited] : [],
      ),
    );
  const logs = () => JSON.stringify([h.lines, serverLog, w.logs]);
  return {
    h,
    task,
    machine,
    token,
    urls,
    links,
    toRunner,
    fromRunner,
    serving,
    online,
    thread,
    launch,
    live,
    spawned,
    exited,
    logs,
  };
}
