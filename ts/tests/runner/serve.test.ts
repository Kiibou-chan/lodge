import { afterEach, expect, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CLOSE, type FromRunner, frame, parseFromRunner, proof, serverKey } from "#core";
import { serveRunner, type websocketLink, writeConfig } from "#runner";
import { type LinkPair, linkPair } from "../core/link-pair.ts";
import { agentWorld, alive, FAKE_CLAUDE } from "./agent-world.ts";
import { BRIEF, SESSION_TOKEN, settle, start } from "./daemon-world.ts";
import { cleanup, harness, TOKEN } from "./runner-io.ts";

afterEach(cleanup);
const agent = agentWorld();

const SERVER = "https://lodge.example.org";
const MACHINE = "m-abc234";
interface Opened {
  readonly url: string;
  readonly machine: string;
  readonly nonce: string;
  readonly pair: LinkPair;
  readonly got: FromRunner[];
}
// A runner set up as `register` and `add-project` leave it, served over in-memory links.
function served(script: object = {}) {
  const folder = agent.folder();
  const h = harness(undefined, async () => ({ server: SERVER, project: "work" }));
  writeConfig(h.config, {
    server: SERVER,
    machine: MACHINE,
    token: TOKEN,
    projects: { work: [folder] },
    agents: { "claude-code": { executable: FAKE_CLAUDE, mode: "default" } },
    limit: 2,
  });
  const io = { ...h.io, env: { ...h.io.env, HOME: h.home, ...agent.env(script) } };
  const opened: Opened[] = [];
  const waiting: { type: string; resolve: () => void }[] = [];
  // A server that cannot be reached closes as the socket would, before open returns.
  let unreachable = false;
  const open: typeof websocketLink = (url, machine, nonce, events) => {
    const pair = linkPair();
    const got: FromRunner[] = [];
    pair.b.join({
      message(text) {
        const parsed = parseFromRunner(text);
        if (parsed.kind !== "parsed") throw new Error(parsed.why);
        got.push(parsed.message);
        for (const w of waiting.filter((w) => w.type === parsed.message.type)) w.resolve();
      },
      closed() {},
    });
    pair.a.join(events);
    opened.push({ url, machine, nonce, pair, got });
    if (unreachable) pair.b.close(1006, "");
    return pair.a;
  };
  const last = (): Opened => {
    const o = opened.at(-1);
    if (!o) throw new Error("nothing opened");
    return o;
  };
  return {
    ...h,
    io,
    opened,
    last,
    serving: serveRunner(io, open),
    unreachable(value: boolean) {
      unreachable = value;
    },
    async handshake(key = TOKEN) {
      const o = last();
      o.pair.b.send(frame({ type: "challenge", proof: proof(serverKey(key), o.nonce) }));
      o.pair.b.send(frame({ type: "welcome", machine: MACHINE, live: [] }));
      await settle();
    },
    frame: (type: string) =>
      new Promise<void>((resolve) => {
        waiting.push({ type, resolve });
      }),
    // The gaps, in milliseconds, between the opens of the next `count` reconnects.
    waits(count: number): number[] {
      const gaps: number[] = [];
      for (let i = 0; i < count; i++) {
        const before = opened.length;
        let waited = 0;
        while (opened.length === before && waited < 120_000) {
          h.timers.advance(1_000);
          waited += 1_000;
        }
        gaps.push(waited);
      }
      return gaps;
    },
  };
}

test("serve_opens_the_runner_url_with_the_machine_and_a_fresh_nonce_and_never_the_token", async () => {
  const s = served();
  await s.handshake();
  const o = s.last();
  expect([o.url, o.machine]).toEqual([`wss://lodge.example.org/api/v1/runner`, MACHINE]);
  expect(o.nonce).toMatch(/^[A-Za-z0-9_-]{43}$/u);
  expect(o.got.map((m) => m.type)).toEqual(["hello"]);
  const outside = JSON.stringify([s.opened.map((x) => [x.url, x.machine, x.nonce]), s.lines]);
  expect(outside).not.toContain(TOKEN);
  expect(s.lines).toContain("err: connected");
  o.pair.b.close(CLOSE.silent, "no frame for 90 seconds; reconnect");
  s.timers.advance(1_000);
  expect(s.opened).toHaveLength(2);
  expect(s.last().nonce).not.toBe(o.nonce);
  process.emit("SIGTERM");
  expect(await s.serving).toBe(0);
});
test("an_unreachable_server_is_tried_again_after_one_second_doubling_to_sixty", async () => {
  const s = served();
  s.unreachable(true);
  s.last().pair.b.close(1006, "");
  expect(s.waits(9)).toEqual([1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
  process.emit("SIGINT");
  expect(await s.serving).toBe(0);
});
test("a_link_up_for_a_minute_reconnects_after_one_second_again", async () => {
  const s = served();
  s.unreachable(true);
  s.last().pair.b.close(1006, "");
  expect(s.waits(3)).toEqual([1000, 2000, 4000]);
  s.unreachable(false);
  expect(s.waits(1)).toEqual([8000]);
  await s.handshake();
  s.timers.advance(30_000);
  s.last().pair.b.close(CLOSE.stopping, "the server is stopping; reconnect");
  expect(s.waits(1)).toEqual([16000]);
  await s.handshake();
  s.timers.advance(60_000);
  s.last().pair.b.close(CLOSE.stopping, "the server is stopping; reconnect");
  expect(s.waits(1)).toEqual([1000]);
  process.emit("SIGTERM");
  expect(await s.serving).toBe(0);
});
test.each([1000, 1001, 1006, 1011, 1013, 4002, 4008, 4009, 4010])(
  "close_code_%d_reconnects_with_backoff",
  async (code) => {
    const s = served();
    await s.handshake();
    s.last().pair.b.close(code, "a reason");
    expect(s.lines).toContain(`err: link closed (${code}): a reason`);
    expect(s.waits(1)).toEqual([1000]);
    process.emit("SIGTERM");
    expect(await s.serving).toBe(0);
  },
);
const FINAL = {
  [CLOSE.versions]:
    "lodge runner serve: the server runs another version of lodge; install the server's version on this machine and start the runner again",
  [CLOSE.unknown]: `lodge runner serve: the server does not know machine ${MACHINE} or its key, or the machine was revoked; register this machine again with lodge runner register ${SERVER}`,
  [CLOSE.replaced]: `lodge runner serve: another runner connected as machine ${MACHINE} and replaced this one; run one runner per machine`,
  [CLOSE.serverProof]: `lodge runner serve: the server at ${SERVER} did not prove it holds this machine's key, so the machine was revoked, the server's data was replaced, or another program answers there; register this machine again if it was revoked`,
};
test.each([CLOSE.versions, CLOSE.unknown, CLOSE.replaced])(
  "close_code_%d_stops_with_one_sentence_and_exit_1",
  async (code) => {
    const s = served();
    await s.handshake();
    s.last().pair.b.close(code, "a reason");
    expect(await s.serving).toBe(1);
    expect(s.lines.at(-1)).toBe(`err: ${FINAL[code]}`);
    s.timers.advance(600_000);
    expect(s.opened).toHaveLength(1);
  },
);
test("a_wrong_server_proof_stops_without_sending_the_key_and_never_retries", async () => {
  const s = served();
  await s.handshake(`lodgem_${"z".repeat(52)}`);
  expect(await s.serving).toBe(1);
  expect(s.last().got).toEqual([]);
  expect(s.last().pair.closed?.code).toBe(CLOSE.serverProof);
  expect(s.lines.at(-1)).toBe(`err: ${FINAL[CLOSE.serverProof]}`);
  s.timers.advance(600_000);
  expect(s.opened).toHaveLength(1);
});
test("a_missing_config_is_one_sentence_and_exit_2_and_opens_nothing", async () => {
  const h = harness();
  const opens: string[] = [];
  const code = await serveRunner(h.io, (url) => {
    opens.push(url);
    throw new Error("not reached");
  });
  expect(code).toBe(2);
  expect(opens).toEqual([]);
  expect(h.lines).toEqual([
    `err: lodge runner serve: no runner config at ${h.config}; register this machine with lodge runner register <server-url>`,
  ]);
});
test.each(["SIGINT", "SIGTERM"] as const)(
  "%s_closes_the_link_leaves_no_timer_or_listener_and_exits_0",
  async (signal) => {
    const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")];
    const s = served();
    await s.handshake();
    expect([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]).toEqual(
      before.map((n) => n + 1),
    );
    // A dropped frame schedules the junk count's minute.
    s.last().pair.b.send(frame({ type: "stop", session: "r-zzzzzz" }));
    expect(s.timers.count).toBeGreaterThan(1);
    process.emit(signal);
    expect(await s.serving).toBe(0);
    expect(s.last().pair.closed).toEqual({
      code: CLOSE.stopping,
      reason: "the runner is stopping",
    });
    expect(s.timers.count).toBe(0);
    expect([process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")]).toEqual(before);
  },
);
// Only a process shows that its group is gone before serve returns.
test("sigterm_ends_every_sessions_process_before_serve_returns", async () => {
  const s = served({ replies: ["ready"] });
  await s.handshake();
  const replied = s.frame("reply");
  s.last().pair.b.send(frame(start({ session: "r-aaaaaa", project: "work" })));
  await replied;
  const { pid } = JSON.parse(readFileSync(`${agent.folder()}/record.json`, "utf8")) as {
    pid: number;
  };
  expect(alive(pid)).toBe(true);
  process.emit("SIGTERM");
  expect(await s.serving).toBe(0);
  expect(alive(pid)).toBe(false);
  expect(s.last().got.map((m) => m.type)).toEqual(["hello", "started", "reply", "exited"]);
  expect(s.last().pair.closed?.code).toBe(CLOSE.stopping);
  const outside = JSON.stringify(s.lines);
  for (const secret of [TOKEN, SESSION_TOKEN, BRIEF]) expect(outside).not.toContain(secret);
});
// Resolves once the process has installed its SIGTERM handler (bit 15 of SigCgt).
async function catchesSigterm(pid: number): Promise<void> {
  for (let i = 0; i < 400; i++) {
    const caught = /^SigCgt:\s*([0-9a-f]+)$/mu.exec(readFileSync(`/proc/${pid}/status`, "utf8"));
    if (caught?.[1] && (BigInt(`0x${caught[1]}`) & (1n << 14n)) !== 0n) return;
    await Bun.sleep(5);
  }
  throw new Error(`process ${pid} never caught SIGTERM`);
}
// Only a process shows a group member that ignores SIGTERM getting SIGKILL before serve returns.
test("a_group_member_ignoring_sigterm_has_had_sigkill_before_serve_returns", async () => {
  const kill = spyOn(process, "kill");
  try {
    const s = served({ grandchildIgnoresTerm: true });
    await s.handshake();
    const replied = s.frame("reply");
    s.last().pair.b.send(frame(start()));
    await replied;
    const { pid, grandchild } = JSON.parse(
      readFileSync(`${agent.folder()}/record.json`, "utf8"),
    ) as { pid: number; grandchild: number };
    await catchesSigterm(grandchild);
    const killed = () => kill.mock.calls.some(([to, name]) => to === -pid && name === "SIGKILL");
    let early = false;
    void s.serving.then(() => {
      early = !killed();
    });
    process.emit("SIGTERM");
    for (let i = 0; i < 200 && !killed(); i++) {
      s.timers.advance(100);
      await settle();
    }
    expect(await s.serving).toBe(0);
    expect(killed()).toBe(true);
    expect(early).toBe(false);
  } finally {
    kill.mockRestore();
  }
});
