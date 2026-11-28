import { expect, test } from "bun:test";
import { agent } from "#app";
import {
  ADA,
  AS_SESSION,
  CHILD,
  type DispatchWorld,
  dispatchWorld,
  ROOT,
  request,
  SESSION,
} from "./dispatch-world.ts";

const KID = "r-k1d001",
  CLOUD = "r-c10d01";
async function placed(w: DispatchWorld) {
  await w.placeLive({ session: KID, task: CHILD, parent: SESSION, starter: SESSION, depth: 1 });
  await w.placeLive({ session: CLOUD, kind: "cloud", mode: "", cloud: "session_abc" });
}
const live = async (w: DispatchWorld) =>
  [...(await w.placements.liveOn("m-laptop")), ...(await w.placements.liveOn("m-desk00"))].map(
    (l) => l.placement.session,
  );

test("welcome_ends_the_local_sessions_missing_from_it_and_answers_those_it_keeps", async () => {
  const w = await dispatchWorld();
  await placed(w);
  await w.placeLive({ session: "r-desk01", machine: "m-desk00" });
  expect(await w.dispatch.welcome("m-laptop", [SESSION, "r-desk01", "r-n0ne00"])).toEqual([
    SESSION,
  ]);
  expect(await live(w)).toEqual([SESSION, CLOUD, "r-desk01"]);
  expect(w.runs.changes.at(-1)).toMatchObject({ actor: "server", change: { id: KID } });
  expect(w.hub.stops).toEqual([]);
});
test("placed_on_answers_only_for_a_live_session_of_that_machine", async () => {
  const w = await dispatchWorld();
  await placed(w);
  expect(await w.dispatch.placedOn("m-laptop", SESSION)).toBe(true);
  expect(await w.dispatch.placedOn("m-desk00", SESSION)).toBe(false);
  await w.dispatch.stop(ADA, "work", KID);
  expect(await w.dispatch.placedOn("m-laptop", KID)).toBe(false);
});
test("a_reply_becomes_one_thread_message_by_the_sessions_actor", async () => {
  const w = await dispatchWorld();
  await w.dispatch.reply("m-laptop", SESSION, "It is drawn.");
  await w.dispatch.reply("m-desk00", SESSION, "Not this machine's.");
  await w.dispatch.reply("m-laptop", SESSION, " \n ");
  expect(w.messages).toEqual([
    {
      project: "work",
      actor: agent(null, { id: SESSION, task: ROOT }),
      ref: `q-${SESSION.slice(2)}`,
      raises: null,
      by: SESSION,
      text: "It is drawn.",
    },
  ]);
});
test("a_reply_over_256_KiB_is_replaced_by_a_sentence_naming_its_size", async () => {
  const w = await dispatchWorld();
  await w.dispatch.reply("m-laptop", SESSION, "é".repeat(128 * 1024 + 1));
  expect(w.messages.map((m) => m.text)).toEqual([
    "lodge left out a reply of 262146 bytes, since a reply holds at most 256 KiB.",
  ]);
});
test("relayed_moves_the_position_forward_only", async () => {
  const w = await dispatchWorld();
  await placed(w);
  await w.dispatch.relayed("m-laptop", SESSION, 5);
  await w.dispatch.relayed("m-laptop", SESSION, 3);
  await w.dispatch.relayed("m-desk00", SESSION, 9);
  await w.dispatch.relayed("m-desk00", CLOUD, 4);
  expect((await w.placements.ofSession("work", SESSION))?.relayed).toBe(5);
  expect((await w.placements.ofSession("work", CLOUD))?.relayed).toBe(4);
});
test("a_declined_say_leaves_the_relayed_position", async () => {
  const w = await dispatchWorld();
  await placed(w);
  await w.dispatch.relayed("m-laptop", SESSION, 5);
  await w.dispatch.declined("m-laptop", SESSION, 6);
  expect((await w.placements.ofSession("work", SESSION))?.relayed).toBe(5);
});
test("an_exited_session_ends_and_closes_the_starts_it_asked_for", async () => {
  const w = await dispatchWorld();
  await placed(w);
  const kid = agent(null, { id: KID, task: CHILD });
  await w.dispatch.launch(kid, request(CHILD, "cloud", null));
  await w.dispatch.exited("m-desk00", KID, 0, null);
  await w.dispatch.exited("m-laptop", CLOUD, 0, null);
  expect(await live(w)).toEqual([SESSION, KID, CLOUD]);
  await w.dispatch.exited("m-laptop", KID, 0, null);
  expect(await live(w)).toEqual([SESSION, CLOUD]);
  expect(w.items.items.map((i) => [i.starter, i.closed])).toEqual([[KID, "ended"]]);
  expect(w.hub.stops).toEqual([]);
});
test("a_lost_link_ends_nothing", async () => {
  const w = await dispatchWorld();
  await placed(w);
  await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null));
  await w.dispatch.lost("m-laptop");
  expect(await live(w)).toEqual([SESSION, KID, CLOUD]);
  expect(await w.items.open("work")).toHaveLength(1);
});
