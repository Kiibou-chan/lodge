import { afterAll, expect, test } from "bun:test";
import { parse } from "#cli";
import { cleanupProjects } from "../e2e/project.ts";
import { answer, clientHarness } from "./client-support.ts";

afterAll(cleanupProjects);
const { invoke } = await clientHarness();
test("usage_and_flags_parse_with_their_required_and_optional_task", () => {
  expect(parse(["task", "usage", "k-000001"], "test")).toEqual({
    kind: "task",
    verb: "usage",
    id: "k-000001",
  });
  expect(parse(["task", "flags"], "test")).toEqual({ kind: "task", verb: "flags", id: null });
  expect(parse(["task", "flags", "k-000001"], "test")).toEqual({
    kind: "task",
    verb: "flags",
    id: "k-000001",
  });
  expect(parse(["task", "usage"], "test")).toMatchObject({ kind: "exit", code: 2 });
});
test("usage_calls_the_api_and_names_every_counter_and_unknown_report", async () => {
  let sent: unknown;
  let url = "";
  const result = await invoke(
    async (req) => {
      sent = await req.json();
      url = req.url;
      return answer({
        result: [
          {
            step: "bu\u001bild",
            entry: 2,
            counts: { input: 10, output: 2, cacheRead: 3, cacheWrite: 4 },
            unknownReports: 1,
            unstamped: 2,
          },
        ],
      });
    },
    "t",
    ["task", "usage", "k-000001"],
  );
  expect(url).toEndWith("/api/v1/task-usage");
  expect(sent).toEqual({ project: "work", id: "k-000001" });
  expect(result).toEqual({
    code: 0,
    err: "",
    out: "build · entry 2 · input 10 · output 2 · cache read 3 · cache write 4 · unknown reports 1 · unstamped reports 2\n",
  });
});
test("flags_calls_the_api_for_one_task_or_the_project_and_cleans_text", async () => {
  for (const id of [null, "k-000001"]) {
    let sent: unknown;
    let url = "";
    const result = await invoke(
      async (req) => {
        sent = await req.json();
        url = req.url;
        return answer({
          result: [
            {
              task: "k-000001",
              flags: [
                { kind: "fix-round", step: "fix", round: 3 },
                { kind: "silent", run: "r-000001", since: "T\u001b1" },
              ],
            },
          ],
        });
      },
      "t",
      ["task", "flags", ...(id ? [id] : [])],
    );
    expect(url).toEndWith("/api/v1/task-flags");
    expect(sent).toEqual({ project: "work", ...(id ? { id } : {}) });
    expect(result).toEqual({
      code: 0,
      err: "",
      out: "k-000001 · fix · fix round 3\nk-000001 · r-000001 · silent since T1\n",
    });
  }
});
test("empty_usage_and_flags_say_what_was_found", async () => {
  const usage = await invoke(async () => answer({ result: [] }), "t", [
    "task",
    "usage",
    "k-000001",
  ]);
  expect(usage.out).toBe("no usage reports\n");
  const flags = await invoke(
    async () => answer({ result: [{ task: "k-000001", flags: [] }] }),
    "t",
    ["task", "flags"],
  );
  expect(flags.out).toBe("no flags\n");
});
