import { expect, test } from "bun:test";
import type { OnlineMachine } from "#app";
import {
  type FromRunner,
  frame,
  parseFromRunner,
  parseToRunner,
  proof,
  serverKey,
  type ToRunner,
} from "#core";
import { result, runnerWorld } from "../api/runner-world.ts";
import { linkPair } from "../core/link-pair.ts";
import { CONFIG, MACHINE_TOKEN, settle, world } from "../runner/daemon-world.ts";

type Launched = { kind: string; session: string };
function gate(): { wait: Promise<void>; open: () => void } {
  let open = () => {};
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

// The server's hub and dispatch and the runner's daemon on one in-memory link, each on fake timers:
// a session that ends while a second start of its chain is unanswered. The runner halts the first
// session's group before it says `exited`, the server's chain waits behind the second launch, and
// the second start's `started` settles beside the frame queue, so the launch never meets the 90 s
// start timer.
test("a_session_exiting_while_a_start_of_its_chain_is_unanswered_ends_and_the_start_succeeds", async () => {
  const w = await runnerWorld();
  const second = gate();
  let asked = 0;
  const r = world({
    folders: async () => {
      asked++;
      if (asked === 2) await second.wait;
      return { server: CONFIG.server, project: "work" };
    },
  });
  const toRunner: ToRunner[] = [];
  const fromRunner: FromRunner[] = [];
  const pair = linkPair();
  const machine: OnlineMachine = {
    id: CONFIG.machine,
    person: "ada",
    label: "desk",
    live: 0,
    agents: { "claude-code": "default" },
  };
  const nonce = r.runner.nonce();
  pair.a.join(w.runners.hub.attach(machine, pair.a, async () => true));
  pair.b.join(r.runner.connect(pair.b));
  const parsing = pair.a.send;
  pair.a.send = (text) => {
    const parsed = parseToRunner(text);
    if (parsed.kind === "parsed") toRunner.push(parsed.message);
    return parsing(text);
  };
  const sending = pair.b.send;
  pair.b.send = (text) => {
    const parsed = parseFromRunner(text);
    if (parsed.kind === "parsed") fromRunner.push(parsed.message);
    return sending(text);
  };
  pair.a.send(frame({ type: "challenge", proof: proof(serverKey(MACHINE_TOKEN), nonce) }));
  await settle();
  expect(w.runners.hub.online("ada").map((m) => m.id)).toEqual([CONFIG.machine]);

  const first = await result<Launched>(w.launch());
  expect(first.kind).toBe("started");
  const firstChild = r.memory.children[0];
  if (!firstChild) throw new Error("the first session was not spawned");
  const dying = gate();
  firstChild.dying = dying.wait;

  const launching = w.launch();
  let answered: Launched | null = null;
  void launching.then(async (response) => {
    answered = await result<Launched>(response);
  });
  for (let i = 0; i < 20 && asked < 2; i++) await settle();
  expect(asked).toBe(2);

  firstChild.exit(0);
  await settle();
  // The group is still being halted, so the server hears nothing of its end yet.
  const exited = () => fromRunner.filter((m) => m.type === "exited");
  expect(firstChild.stopped).toBe(true);
  expect(exited()).toEqual([]);
  dying.open();
  await settle();
  expect(exited()).toMatchObject([{ session: first.session, code: 0 }]);
  expect(answered).toBeNull();

  second.open();
  for (let i = 0; i < 20 && answered === null; i++) await settle();
  expect(answered).toMatchObject({ kind: "started" });
  const next = (answered as Launched | null)?.session ?? "";
  expect((await w.runners.placements.ofSession("work", first.session))?.live).toBe(false);
  expect((await w.runners.placements.ofSession("work", next))?.live).toBe(true);

  w.timers.advance(90_000);
  r.timers.advance(90_000);
  await settle();
  expect(toRunner.filter((m) => m.type === "stop")).toEqual([]);
  expect((await w.runners.placements.ofSession("work", next))?.live).toBe(true);
  expect(r.memory.children).toHaveLength(2);
  expect(r.memory.children[1]?.stopped).toBe(false);
  await w.database.close();
});
