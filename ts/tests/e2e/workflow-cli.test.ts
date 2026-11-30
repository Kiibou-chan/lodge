import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "#cli";
import { version } from "../../package.json";
import { workflowServer } from "./workflow-support.ts";

test("workflow_commands_adopt_show_history_settings_and_query_starts", async () => {
  const w = await workflowServer();
  const root = mkdtempSync(join(tmpdir(), "lodge-workflow-"));
  try {
    mkdirSync(join(root, ".git"));
    writeFileSync(
      join(root, ".lodge.toml"),
      '[server]\nurl = "https://lodge.test"\nproject = "work"\n',
    );
    async function cli(...argv: string[]) {
      let out = "",
        err = "";
      const code = await run(["workflow", ...argv], {
        cwd: root,
        env: { LODGE_TOKEN: w.issued.secret },
        fetch: w.fetchWorkflow,
        version,
        out: (s) => {
          out += s;
        },
        err: (s) => {
          err += s;
        },
      });
      return { code, out, err };
    }
    expect(await cli("adopt", "--by", "ada", "--words", "Use both defaults.")).toMatchObject({
      code: 0,
      out: expect.stringContaining("waits for ada"),
      err: "",
    });
    const held = (await w.call("held", {}, true)).result;
    expect((await w.call("approve", { seq: held[0].seq }, true)).status).toBe(200);
    expect(await cli("show", "task")).toMatchObject({
      code: 0,
      out: expect.stringContaining("kind: task"),
      err: "",
    });
    expect(await cli("history")).toMatchObject({
      code: 0,
      out: expect.stringContaining("by ada"),
      err: "",
    });
    expect(
      await cli("settings", "--silent-after", "45", "--by", "ada", "--words", "Give it longer."),
    ).toMatchObject({ code: 0, out: expect.stringContaining("applied and flagged"), err: "" });
    expect(await cli("settings")).toMatchObject({
      code: 0,
      out: expect.stringContaining("silent after: 45 minutes"),
      err: "",
    });
    expect(
      await cli(
        "settings",
        "--repository",
        "/synthetic/mixed",
        "--silent-after",
        "55",
        "--by",
        "ada",
        "--words",
        "Use this clone and time.",
      ),
    ).toMatchObject({ code: 0, err: "" });
    const mixed = (await w.call("held", {}, true)).result as {
      act: string;
      seq: number;
      after: { values: unknown };
    }[];
    const repository = mixed.find((row) => row.act === "repository-change");
    expect(repository?.after.values).toEqual({ repository: "/synthetic/mixed" });
    await cli("settings", "--silent-after", "65", "--by", "ada", "--words", "Longer again.");
    expect(
      (await w.call("decline", { seq: repository?.seq, reason: "Wrong clone." }, true)).status,
    ).toBe(200);
    expect(await w.workflow.settings.of("work")).toMatchObject({
      repository: null,
      silentAfter: 65,
    });
    const task = (await w.call("task-new", { title: "Build" })).result;
    expect(await cli("may-start", task.id, "builder", "--as", "coordinator")).toMatchObject({
      code: 0,
      out: "may start\n",
      err: "",
    });
    expect(await cli("may-start", task.id, "builder")).toMatchObject({
      code: 1,
      out: expect.stringContaining("plain session"),
      err: "",
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
