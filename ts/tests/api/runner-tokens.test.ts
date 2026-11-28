import { expect, test } from "bun:test";
import type { Start } from "#core";
import { flush, runnerWorld } from "./runner-world.ts";

type World = Awaited<ReturnType<typeof runnerWorld>>;
const AGENTS = { "claude-code": "default", codex: "read-only" } as const;

// The tokens minted for the session's run that are still live, read from the store.
async function liveTokens(w: World, session: string) {
  const run = (await w.options.runs.runs("work")).find((r) => r.id === session);
  if (!run) throw new Error(`no run ${session}`);
  return (await w.accounts.tokens()).filter((t) => t.id === run.token && t.revoked === null);
}
// Launches and answers the start as told; a lost start waits out START_MS, 90 s, with a pong
// after the first millisecond so only the start times out.
async function launched(w: World, agent: keyof typeof AGENTS, how: "started" | "refused" | "lost") {
  await w.connect(AGENTS);
  w.answerWith((start) =>
    how === "lost"
      ? null
      : how === "refused"
        ? { type: "refused", session: start.session, reason: "busy" }
        : { type: "started", session: start.session, mode: start.mode, cloud: null },
  );
  const launching = w.launch(agent);
  if (how === "lost") {
    for (let i = 0; i < 20 && !w.received.some((m) => m.type === "start"); i++) await flush();
    w.timers.advance(1);
    w.send({ type: "pong" });
    await flush();
    w.timers.advance(89_999);
  }
  const answer = await launching;
  const start = w.received.find((m): m is Start => m.type === "start");
  if (!start) throw new Error("no start was sent");
  const { result } = (await answer.json()) as { result: unknown };
  return { status: answer.status, body: result, start };
}
for (const how of ["refused", "lost"] as const) {
  test(`a_${how}_claude_code_start_revokes_the_token_it_minted`, async () => {
    const w = await runnerWorld();
    const { status, body, start } = await launched(w, "claude-code", how);
    expect(status).toBe(200);
    expect(body).toMatchObject({ kind: "refused" });
    expect(typeof start.token).toBe("string");
    expect(await liveTokens(w, start.session)).toEqual([]);
    await w.database.close();
  });
  test(`a_${how}_codex_start_has_no_token_to_revoke_and_ends_without_an_error`, async () => {
    const w = await runnerWorld();
    const { status, body, start } = await launched(w, "codex", how);
    expect(status).toBe(200);
    expect(body).toMatchObject({ kind: "refused" });
    expect(start.token).toBeNull();
    expect(await liveTokens(w, start.session)).toEqual([]);
    expect((await w.runners.placements.ofSession("work", start.session))?.live).toBe(false);
    await w.database.close();
  });
}
test.each([
  ["claude-code", 1],
  ["codex", 0],
] as const)("a_started_%s_session_holds_%i_live_tokens", async (agent, live) => {
  const w = await runnerWorld();
  const { body, start } = await launched(w, agent, "started");
  expect(body).toMatchObject({ kind: "started" });
  expect(start.token === null).toBe(live === 0);
  expect(await liveTokens(w, start.session)).toHaveLength(live);
  await w.database.close();
});
