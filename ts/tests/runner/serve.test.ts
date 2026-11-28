import { afterEach, expect, test } from "bun:test";
import { CLOSE } from "#core";
import { serveRunner } from "#runner";
import { FAKE_CLAUDE } from "./agent-world.ts";
import { cleanup, harness, TOKEN } from "./runner-io.ts";
import { MACHINE, SERVER, serveWorld } from "./serve-world.ts";

afterEach(cleanup);
const { served } = serveWorld();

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
test("a_served_runner_with_cloud_in_its_config_offers_it_in_its_hello", async () => {
  const s = served({}, { cloud: { executable: FAKE_CLAUDE, mode: "" } });
  await s.handshake();
  expect(s.last().got[0]).toMatchObject({
    type: "hello",
    agents: { "claude-code": "default", cloud: "" },
  });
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
