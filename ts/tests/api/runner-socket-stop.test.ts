import { expect, test } from "bun:test";
import { world as hubWorld, M1, START } from "./hub-world.ts";
import { flush, KNOWN, over, UNKNOWN, world } from "./socket-world.ts";

const STOPPING = { code: 1001, reason: "the server is stopping; reconnect" };

test("stopping_closes_waiting_and_attached_links_as_the_server_stopping_and_leaves_no_timer", async () => {
  const w = world();
  const waiting = await w.connect(UNKNOWN);
  const attached = await w.connect(KNOWN);
  attached.hello();
  await flush();
  expect(w.timers.count).toBe(1);
  w.stopping();
  expect(waiting.pair.closed).toEqual(STOPPING);
  expect(attached.pair.closed).toEqual(STOPPING);
  expect(w.hub.heard.filter((h) => h.startsWith("closed"))).toEqual([
    `closed ${STOPPING.code} ${STOPPING.reason}`,
  ]);
  expect(w.timers.count).toBe(0);
});

test("stopping_ends_the_hubs_links_so_their_pings_silences_and_pending_starts_are_cancelled", async () => {
  const h = hubWorld();
  const w = over(h.hub, h.timers);
  expect(KNOWN).toBe(M1);
  const r = await w.connect(KNOWN);
  r.hello();
  await flush();
  const started = h.hub.start(M1, START);
  expect(h.timers.count).toBe(3);
  w.stopping();
  expect(await started).toEqual({ kind: "lost" });
  expect(r.pair.closed).toEqual(STOPPING);
  expect(h.events.calls).toContain(`lost ${M1}`);
  expect(h.timers.count).toBe(0);
  expect(h.hub.online("ada")).toEqual([]);
});
