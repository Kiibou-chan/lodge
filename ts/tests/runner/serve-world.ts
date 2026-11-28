import { readFileSync } from "node:fs";
import { type FromRunner, frame, parseFromRunner, proof, serverKey } from "#core";
import { serveRunner, type websocketLink, writeConfig } from "#runner";
import { type LinkPair, linkPair } from "../core/link-pair.ts";
import { agentWorld, FAKE_CLAUDE } from "./agent-world.ts";
import { settle } from "./daemon-world.ts";
import { harness, TOKEN } from "./runner-io.ts";

export const SERVER = "https://lodge.example.org";
export const MACHINE = "m-abc234";
interface Opened {
  readonly url: string;
  readonly machine: string;
  readonly nonce: string;
  readonly pair: LinkPair;
  readonly got: FromRunner[];
}
// A runner set up as `register` and `add-project` leave it, served over in-memory links.
function served(agent: ReturnType<typeof agentWorld>, script: object, agents: object) {
  const folder = agent.folder();
  const h = harness(undefined, async () => ({ server: SERVER, project: "work" }));
  writeConfig(h.config, {
    server: SERVER,
    machine: MACHINE,
    token: TOKEN,
    projects: { work: [folder] },
    agents: { "claude-code": { executable: FAKE_CLAUDE, mode: "default" }, ...agents },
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
    recordPath: `${folder}/record.json`,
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
// Served over in-memory links, with the fake agent's scratch folder and its record.
export function serveWorld() {
  const agent = agentWorld();
  return {
    // `agents` adds to the config's claude-code.
    served: (script: object = {}, agents: object = {}) => served(agent, script, agents),
    // The fake writes its record once a stubborn grandchild catches SIGTERM.
    record: () =>
      JSON.parse(readFileSync(`${agent.folder()}/record.json`, "utf8")) as {
        pid: number;
        grandchild: number;
      },
  };
}
