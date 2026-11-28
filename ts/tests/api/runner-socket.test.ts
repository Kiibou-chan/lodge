import { expect, test } from "bun:test";
import { runnerUpgrade } from "#api";
import { frame, proof, runnerKey } from "#core";
import {
  AUTH,
  flush,
  KEYS,
  KNOWN,
  machine,
  NONCE,
  REVOKED,
  RUNNER_KEY,
  TOKEN,
  UNKNOWN,
  world,
} from "./socket-world.ts";

test("the_upgrade_takes_the_two_headers_and_nothing_else", () => {
  const request = (headers: Record<string, string>, query = "") =>
    new Request(`http://lodge.test/api/v1/runner${query}`, { headers });
  expect(runnerUpgrade(request({ "Lodge-Machine": KNOWN, "Lodge-Nonce": NONCE }))).toEqual({
    machine: KNOWN,
    nonce: NONCE,
  });
  for (const headers of [
    {},
    { "Lodge-Machine": KNOWN },
    { "Lodge-Nonce": NONCE },
    { "Lodge-Machine": "k-3m8qk2", "Lodge-Nonce": NONCE },
    { "Lodge-Machine": `${KNOWN}x`, "Lodge-Nonce": NONCE },
    { "Lodge-Machine": KNOWN, "Lodge-Nonce": "A".repeat(42) },
    { "Lodge-Machine": KNOWN, "Lodge-Nonce": `${"A".repeat(42)}=` },
    { "Lodge-Machine": KNOWN, "Lodge-Nonce": "A".repeat(44) },
    { Cookie: "lodge_session=abc", Authorization: `Bearer ${TOKEN}` },
  ])
    expect(runnerUpgrade(request(headers))).toBeNull();
  expect(runnerUpgrade(request({}, `?machine=${KNOWN}&nonce=${NONCE}&token=${TOKEN}`))).toBeNull();
});

test("a_known_machine_is_challenged_with_the_server_key", async () => {
  const w = world();
  const r = await w.connect(KNOWN);
  expect(r.received).toEqual([{ type: "challenge", proof: proof(KEYS.server, NONCE) }]);
});

test("an_unknown_or_revoked_machine_is_challenged_under_the_process_secret", async () => {
  const w = world();
  w.store.set(REVOKED, { machine: machine(REVOKED, "2026-11-28T11:00:00+01:00"), keys: KEYS });
  const secret = "07".repeat(32);
  for (const id of [UNKNOWN, REVOKED]) {
    const r = await w.connect(id);
    expect(r.received).toEqual([{ type: "challenge", proof: proof(secret, id + NONCE) }]);
  }
  expect(w.draws).toEqual([32]);
});

test("two_connects_with_one_nonce_get_equal_proofs_for_known_and_unknown_machines", async () => {
  const w = world();
  for (const id of [KNOWN, UNKNOWN]) {
    const one = await w.connect(id);
    const two = await w.connect(id);
    expect(one.received).toEqual(two.received);
    const other = await w.connect(id, "B".repeat(43));
    expect(other.received).not.toEqual(one.received);
  }
});

test("a_good_hello_attaches_the_machine_and_hands_the_hub_every_frame_from_hello_on", async () => {
  const w = world();
  const r = await w.connect(KNOWN);
  r.hello();
  await flush();
  expect(w.hub.attached.map((a) => a.machine)).toEqual([
    { id: KNOWN, person: "ada", label: "desk", live: 1, agents: { "claude-code": "default" } },
  ]);
  r.send({ type: "pong" });
  r.pair.b.close(1000, "bye");
  expect(w.hub.heard.length).toBe(3);
  expect(JSON.parse(w.hub.heard[0] ?? "")).toMatchObject({ type: "hello", key: RUNNER_KEY });
  expect(w.hub.heard.slice(1)).toEqual([frame({ type: "pong" }), "closed 1000 bye"]);
  expect(w.checked).toEqual([RUNNER_KEY]);
  expect(await w.hub.attached[0]?.valid()).toBe(true);
  w.store.set(KNOWN, { machine: machine(KNOWN, "2026-11-28T12:00:00+01:00"), keys: KEYS });
  expect(await w.hub.attached[0]?.valid()).toBe(false);
});

test("a_wrong_key_an_unknown_machine_and_a_revoked_machine_close_alike_and_each_runs_the_check_once", async () => {
  const w = world();
  w.store.set(REVOKED, { machine: machine(REVOKED, "2026-11-28T11:00:00+01:00"), keys: KEYS });
  const wrong = runnerKey("lodgem_other");
  for (const [id, key] of [
    [KNOWN, wrong],
    [UNKNOWN, RUNNER_KEY],
    [REVOKED, RUNNER_KEY],
  ] as const) {
    w.checked.length = 0;
    const r = await w.connect(id);
    r.hello(key);
    await flush();
    expect(r.pair.closed).toEqual(AUTH);
    expect(w.checked).toEqual([key]);
  }
  expect(w.hub.attached).toEqual([]);
});

test("a_wrong_runner_key_closes_before_any_other_frame_is_read", async () => {
  const w = world();
  const r = await w.connect(KNOWN);
  r.hello(runnerKey("lodgem_other"));
  r.send({ type: "pong" });
  r.send({ type: "reply", session: "r-3m8qk2", text: "x" });
  await flush();
  expect(r.pair.closed).toEqual(AUTH);
  expect(w.hub.heard).toEqual([]);
  expect(w.checked.length).toBe(1);
});

test("the_stored_check_is_not_a_key_that_opens_the_link", async () => {
  const w = world();
  expect(KEYS.check).not.toBe(RUNNER_KEY);
  const r = await w.connect(KNOWN);
  r.hello(KEYS.check);
  await flush();
  expect(r.pair.closed).toEqual(AUTH);
  const s = await w.connect(KNOWN);
  s.hello(KEYS.server);
  await flush();
  expect(s.pair.closed).toEqual(AUTH);
});

test("a_frame_before_hello_closes_alike_for_known_and_unknown_machines", async () => {
  const w = world();
  const closes: unknown[] = [];
  for (const id of [KNOWN, UNKNOWN]) {
    const r = await w.connect(id);
    r.send({ type: "pong" });
    await flush();
    closes.push(r.pair.closed);
  }
  expect(closes).toEqual([
    { code: 4002, reason: "say hello first; update the runner" },
    { code: 4002, reason: "say hello first; update the runner" },
  ]);
  expect(w.checked).toEqual([]);
});

test("a_frame_before_the_challenge_closes_the_link_and_no_challenge_follows", async () => {
  const w = world();
  let release = () => {};
  w.lookups.hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const r = await w.connect(KNOWN);
  r.hello();
  expect(r.pair.closed).toEqual({
    code: 4002,
    reason: "wait for the challenge, then say hello; update the runner",
  });
  release();
  await flush();
  expect(r.received).toEqual([]);
  expect(w.checked).toEqual([]);
  expect(w.timers.count).toBe(0);
});

test("a_runner_of_another_version_is_closed_naming_both_versions", async () => {
  const w = world();
  const r = await w.connect(KNOWN);
  r.hello(RUNNER_KEY, "0.2.9");
  await flush();
  expect(r.pair.closed).toEqual({
    code: 4001,
    reason: "the server runs lodge 0.3.0, the runner 0.2.9; run one version on both",
  });
  expect(w.hub.attached).toEqual([]);
});

test("a_malformed_hello_closes_with_the_parsers_reason", async () => {
  const w = world();
  const r = await w.connect(KNOWN);
  r.pair.b.send('{"type":"hello","version":"0.3.0","live":[],"agents":{},"key":"short"}');
  await flush();
  expect(r.pair.closed).toEqual({
    code: 4002,
    reason: "frame refused (key: must be 64 lowercase hex characters); update the runner",
  });
  expect(w.checked).toEqual([]);
});

test("a_link_without_hello_for_10_seconds_is_closed", async () => {
  const w = world();
  const r = await w.connect(UNKNOWN);
  w.timers.advance(9_999);
  expect(r.pair.closed).toBeNull();
  w.timers.advance(1);
  expect(r.pair.closed).toEqual({ code: 4008, reason: "no hello within 10 seconds; reconnect" });
  const s = await w.connect(KNOWN);
  s.hello();
  await flush();
  w.timers.advance(60_000);
  expect(s.pair.closed).toBeNull();
  expect(w.timers.count).toBe(0);
});

test("a_failed_lookup_closes_the_link_as_a_server_failure", async () => {
  const w = world();
  w.lookups.fail = true;
  const r = await w.connect(KNOWN);
  expect(r.received).toEqual([]);
  expect(r.pair.closed).toEqual({ code: 1011, reason: "the server failed; reconnect" });
  expect(w.timers.count).toBe(0);
});

test("the_log_holds_no_key_nonce_or_proof", async () => {
  const w = world();
  const r = await w.connect(KNOWN);
  r.hello(runnerKey("lodgem_other"));
  const s = await w.connect(KNOWN);
  s.hello();
  await flush();
  const all = w.log.join("\n");
  for (const secret of [RUNNER_KEY, runnerKey("lodgem_other"), KEYS.check, KEYS.server, NONCE])
    expect(all).not.toContain(secret);
  expect(all).not.toContain(proof(KEYS.server, NONCE));
});
