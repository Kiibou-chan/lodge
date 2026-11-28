import { expect, test } from "bun:test";
import { hookSender } from "#cli";
import { report } from "#hook";
import { CLOUD, cloudWorld } from "./cloud-world.ts";
import { flush, result } from "./runner-world.ts";

const RAW = "func f() {\n\treturn \u001b[31mred‮​\n}";
const CLEANED = "func f() {\n\treturn [31mred\n}";

test("a_local_and_a_cloud_reply_store_the_same_cleaned_text_with_its_tabs", async () => {
  const w = await cloudWorld();
  const local = await w.launched("claude-code");
  const cloud = await w.launched("cloud");
  w.send({ type: "reply", session: local.session, text: RAW });
  await result(w.token("session-reply", { claudeSession: CLOUD, text: RAW }));
  await flush();
  expect((await w.messages(local.thread)).at(-1)).toEqual([local.session, CLEANED]);
  expect((await w.messages(cloud.thread)).at(-1)).toEqual([cloud.session, CLEANED]);
  w.send({ type: "reply", session: local.session, text: "​\u001b \n" });
  await flush();
  expect(await w.messages(local.thread)).toHaveLength(2);
  await w.database.close();
});

test("a_cloud_stop_payload_through_the_hook_lands_in_the_thread_as_the_session", async () => {
  const w = await cloudWorld();
  const cloud = await w.launched("cloud");
  const env = { LODGE_SERVER: "https://lodge.test/work", CLAUDE_CODE_REMOTE: "true" };
  // The cloud environment adds the project token to the hook's requests on the way out.
  const send = hookSender({
    fetch: (request) => {
      const withSecret = new Request(request);
      withSecret.headers.set("Authorization", `Bearer ${w.issued.secret}`);
      return w.fetch(withSecret);
    },
    version: "0.3.0",
    env,
  });
  const stop = {
    session_id: CLOUD,
    transcript_path: "/synthetic/transcripts/cloud.jsonl",
    cwd: "/synthetic/project",
    hook_event_name: "Stop",
    stop_hook_active: false,
    last_assistant_message: "Made-up answer from the cloud.",
  };
  await report(stop, { env, transcripts: async () => null, send });
  await flush();
  expect((await w.messages(cloud.thread)).at(-1)).toEqual([
    cloud.session,
    "Made-up answer from the cloud.",
  ]);
  const run = await result<{ usage: unknown[] }>(
    w.token("session-show", { session: cloud.session }),
  );
  expect(run.usage).toMatchObject([{ claudeSession: CLOUD, usage: "unknown" }]);
  await w.database.close();
});
