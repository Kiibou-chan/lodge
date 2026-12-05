import { describe, expect, test } from "bun:test";
import { sql } from "kysely";
import { openDatabase } from "../../../src/store/schema.ts";
import { chatDesk } from "../../server/chats/desk.ts";
import { chatKeep, type KeptChat } from "../../server/chats/keep.ts";
import type { ChatLog } from "../../server/chats/log.ts";
import { projectRows, type Rows } from "../../server/rows.ts";
import { approveContract, garden, propose, row, seeder, temporary, turn } from "./fixtures.ts";

function desk(options: Partial<Parameters<typeof chatDesk>[0]> = {}, initial: ChatLog[] = []) {
  const data = new Map<string, Rows>();
  const labels = new Map<string, string>();
  return chatDesk(
    {
      seeders: new Map(),
      create: async () => seeder(),
      rename: (name, label) => {
        labels.set(name, label);
      },
      label: (name) => labels.get(name),
      rows: {
        prepare: async () => {},
        take: async (name) => data.get(name) ?? {},
        put: async (name, rows) => {
          data.set(name, rows);
        },
        move: async (from, to) => {
          data.set(to, data.get(from) ?? {});
          data.delete(from);
        },
      },
      keep: { all: async () => [], drop: async () => {}, save: async () => {} },
      person: async () => null,
      ...options,
    },
    initial,
  );
}

describe("chat desk", () => {
  test.each(["direct", "proposed"] as const)(
    "a failed %s rename leaves the source rows and address intact",
    async (kind) => {
      const database = await openDatabase(":memory:");
      try {
        await sql`create table rename_fixture (project text, title text)`.execute(database.db);
        const project = "garden";
        const destination = "seed-library";
        const rows = projectRows(database.db);
        const log = garden().log;
        const item = log.put({
          kind: "call",
          by: "session",
          tool: "propose",
          operation: "project-rename",
          title: "Rename the garden",
          text: "Name the seed library.",
          value: "Seed Library",
        }).id;
        await rows.put(project, { rename_fixture: [{ title: "Seed list" }] });
        await rows.put(destination, { rename_fixture: [{ title: "Seed catalogue" }] });
        await sql`create trigger reject_destination before insert on rename_fixture
        when new.project = 'seed-library' begin select raise(abort, 'Destination refused'); end`.execute(
          database.db,
        );
        const chats = desk({ rows, seeders: new Map([[project, seeder()]]) }, [log]);
        const rename =
          kind === "direct"
            ? chats.answer("chat-rename", { project, name: "Seed Library" })
            : chats.answer("chat-act", { project, item, accept: true });
        const result = await rename?.catch((error: unknown) => error);
        expect((await rows.take(project))["rename_fixture"]).toEqual([
          { project, title: "Seed list" },
        ]);
        expect((await rows.take(destination))["rename_fixture"]).toEqual([
          { project: destination, title: "Seed catalogue" },
        ]);
        expect(chats.nameOf(project)).toBe(project);
        expect(chats.projects()).toEqual([project]);
        expect(result).toBeInstanceOf(Error);
        expect(String(result)).toContain("Destination refused");
        expect(chats.events(project).at(-1)?.id).toBe(item);
      } finally {
        await database.close();
      }
    },
  );

  test("a failed row move releases a newly created destination for retry", async () => {
    const database = await openDatabase(":memory:");
    try {
      await database.db.insertInto("heads").values({ project: "garden", rev: 1 }).execute();
      await sql`create trigger reject_destination before insert on heads
        when new.project = 'seed-library' and new.rev = 1
        begin select raise(abort, 'Destination refused'); end`.execute(database.db);
      const { log } = garden();
      const chats = desk(
        {
          rows: projectRows(database.db),
          seeders: new Map([[log.project, seeder()]]),
          create: async (project) => {
            await database.db.insertInto("heads").values({ project, rev: 0 }).execute();
            return seeder();
          },
        },
        [log],
      );
      const body = { project: log.project, name: "Seed Library" };
      await expect(chats.answer("chat-rename", body)).rejects.toThrow("Destination refused");
      await sql`drop trigger reject_destination`.execute(database.db);
      await expect(chats.answer("chat-rename", body)).resolves.toEqual({ project: "seed-library" });
    } finally {
      await database.close();
    }
  });

  test("a second new project cannot take over a renamed project's address", async () => {
    const chats = desk();
    const first = (await chats.answer("project-new", {})) as { project: string };
    await chats.answer("chat-rename", { project: first.project, name: "Seed Library" });
    const second = (await chats.answer("project-new", {})) as { project: string };
    expect(second.project).not.toBe(first.project);
    expect(chats.nameOf(first.project)).toBe("seed-library");
    expect(chats.nameOf(second.project)).toBe(second.project);
  });

  test("concurrent approvals create one task for a draft row", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    row(bed);
    const item = propose(bed, "plan");
    const task = Promise.withResolvers<Record<string, unknown>>();
    let requested = 0;
    const chats = desk(
      {
        seeders: new Map([
          [
            log.project,
            seeder(async () => {
              requested += 1;
              return task.promise;
            }),
          ],
        ]),
      },
      [log],
    );
    const body = { project: log.project, item, accept: true };
    const first = chats.answer("chat-act", body);
    const second = chats.answer("chat-act", body);
    task.resolve({ id: "task-labels" });
    await Promise.all([first, second]);
    expect(requested).toBe(1);
    expect(
      log.events.filter(
        (event) => event.kind === "call" && event.tool === "answer" && event.proposal === item,
      ),
    ).toHaveLength(1);
  });

  test("a fresh desk resumes a partial approval from the saved project", () =>
    temporary(async (folder) => {
      const { log, bed } = garden();
      approveContract(bed);
      const first = row(bed);
      const second = row(bed);
      const item = propose(bed, "plan");
      let requested = 0;
      const database = await openDatabase(":memory:");
      try {
        await sql`create table task_fixture (project text, id text)`.execute(database.db);
        const rows = projectRows(database.db);
        const create = async () =>
          seeder(async () => {
            requested += 1;
            if (requested === 2) throw new Error("Task creation failed");
            const id = `task-${requested}`;
            await sql`insert into task_fixture (project, id) values (${log.project}, ${id})`.execute(
              database.db,
            );
            return { id };
          });
        const keep = chatKeep(folder);
        await keep.save({
          project: log.project,
          label: null,
          log: log.kept(),
          rows: await rows.take(log.project),
        });
        const chats = desk({ rows, create, keep });
        await chats.resume();
        const body = { project: log.project, item, accept: true };
        await expect(chats.answer("chat-act", body)).rejects.toThrow("Task creation failed");
        const [saved] = await keep.all();
        expect(saved?.log.approvalTasks?.[item]).toEqual({ [first]: "task-1" });
        expect(saved?.rows["task_fixture"]).toEqual([{ project: log.project, id: "task-1" }]);

        await rows.put(log.project, {});
        const fresh = desk({ rows, create, keep: chatKeep(folder) });
        await fresh.resume();
        await fresh.answer("chat-act", body);
        expect(requested).toBe(3);
        expect(fresh.events(log.project).at(-1)).toMatchObject({
          tool: "answer",
          tasks: { [first]: "task-1", [second]: "task-3" },
        });
        expect((await rows.take(log.project))["task_fixture"]).toEqual([
          { project: log.project, id: "task-1" },
          { project: log.project, id: "task-3" },
        ]);
      } finally {
        await database.close();
      }
    }));

  test("a failed task checkpoint asks for a retry and retains the created task", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    const step = row(bed);
    const item = propose(bed, "plan");
    let requested = 0;
    let saving = false;
    let saved: KeptChat = { project: log.project, label: null, log: log.kept(), rows: {} };
    const chats = desk({
      create: async () => seeder(async () => ({ id: `task-${++requested}` })),
      keep: {
        all: async () => [structuredClone(saved)],
        drop: async () => {},
        save: async (chat) => {
          if (!saving) throw new Error("Save refused");
          saved = structuredClone(chat);
        },
      },
    });
    await chats.resume();
    const body = { project: log.project, item, accept: true };
    await expect(chats.answer("chat-act", body)).rejects.toThrow(
      "Retry approval to save the existing links",
    );
    expect(saved.log.approvalTasks).toBeUndefined();
    expect(chats.events(log.project).at(-1)?.id).toBe(item);

    saving = true;
    await chats.answer("chat-act", body);
    expect(requested).toBe(1);
    expect(saved.log.events.at(-1)).toMatchObject({ tool: "answer", tasks: { [step]: "task-1" } });
  });

  test("rewinding a partial approval clears links to the tasks it removes", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    const first = row(bed);
    const second = row(bed);
    const item = propose(bed, "plan");
    let requested = 0;
    const chats = desk(
      {
        seeders: new Map([
          [
            log.project,
            seeder(async () => {
              if (++requested === 2) throw new Error("Task creation failed");
              return { id: `task-${requested}` };
            }),
          ],
        ]),
      },
      [log],
    );
    const to = bed.put({ kind: "message", by: "person", text: "Check the labels." }).id;
    bed.marks.set(to, { project: log.project, label: null, rows: {} });
    const body = { project: log.project, item, accept: true };
    await expect(chats.answer("chat-act", body)).rejects.toThrow("Task creation failed");
    await chats.answer("chat-rewind", { project: log.project, to });
    expect(log.approvalTasks.has(item)).toBe(false);
    await chats.answer("chat-act", body);
    expect(log.events.at(-1)).toMatchObject({
      tool: "answer",
      tasks: { [first]: "task-3", [second]: "task-4" },
    });
  });

  test("declining a partial approval retains the links for reconciliation", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    const first = row(bed);
    row(bed);
    const item = propose(bed, "plan");
    let requested = 0;
    const chats = desk(
      {
        seeders: new Map([
          [
            log.project,
            seeder(async () => {
              if (++requested === 2) throw new Error("Task creation failed");
              return { id: "task-labels" };
            }),
          ],
        ]),
      },
      [log],
    );
    const body = { project: log.project, item };
    await expect(chats.answer("chat-act", { ...body, accept: true })).rejects.toThrow(
      "Task creation failed",
    );
    await expect(chats.answer("chat-act", { ...body, accept: false })).rejects.toThrow(
      "already created",
    );
    expect(log.approvalTasks.get(item)).toEqual({ [first]: "task-labels" });
  });

  test("a replacement proposal cannot duplicate tasks from a partial approval", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    row(bed);
    row(bed);
    const item = propose(bed, "plan");
    let requested = 0;
    const chats = desk(
      {
        seeders: new Map([
          [
            log.project,
            seeder(async () => {
              if (++requested === 2) throw new Error("Task creation failed");
              return { id: `task-${requested}` };
            }),
          ],
        ]),
      },
      [log],
    );
    const body = { project: log.project, accept: true };
    await expect(chats.answer("chat-act", { ...body, item })).rejects.toThrow(
      "Task creation failed",
    );
    const replacement = propose(bed, "plan");
    await expect(chats.answer("chat-act", { ...body, item: replacement })).rejects.toThrow(
      "already created",
    );
    expect(requested).toBe(2);
  });

  test("taking back an input cannot rebind a recorded plan proposal", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    row(bed);
    const removed = row(bed);
    const item = propose(bed, "plan");
    bed.put({
      kind: "call",
      by: "person",
      tool: "take-back",
      what: { kind: "plan", of: bed.thread ?? "" },
      plan: bed.thread ?? "",
      text: "Use one row.",
      also: [],
      events: [removed],
      keep: true,
      branches: [],
    });
    let requested = 0;
    const chats = desk(
      {
        seeders: new Map([[log.project, seeder(async () => ({ id: `task-${++requested}` }))]]),
      },
      [log],
    );
    await expect(
      chats.answer("chat-act", { project: log.project, item, accept: true }),
    ).rejects.toThrow("changed");
    expect(requested).toBe(0);
  });

  test("a stale plan approval creates no tasks or answer", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    row(bed);
    const item = propose(bed, "plan");
    row(bed);
    let requested = 0;
    const chats = desk(
      {
        seeders: new Map([[log.project, seeder(async () => ({ id: `task-${++requested}` }))]]),
      },
      [log],
    );
    await expect(
      chats.answer("chat-act", { project: log.project, item, accept: true }),
    ).rejects.toThrow("changed");
    expect(requested).toBe(0);
    expect(log.events.at(-1)).toMatchObject({ tool: "step" });
  });

  test("undoing a rename reclaims the previous project address", async () => {
    const chats = desk();
    const { project } = (await chats.answer("project-new", {})) as { project: string };
    await chats.answer("chat-rename", { project, name: "Seed Library" });
    const entry = chats.events("seed-library").at(-1)?.id;
    await chats.answer("chat-undo", { project: "seed-library", entry });
    expect(chats.nameOf("seed-library")).toBe(project);
    expect(chats.nameOf(project)).toBe(project);
  });

  test("an active turn does not grant writes without its credential", async () => {
    const { log, bed } = garden();
    const ended = Promise.withResolvers<string | null>();
    const started = Promise.withResolvers<void>();
    const chats = desk(
      {
        seeders: new Map([[log.project, seeder()]]),
        runTurn: async () => {
          started.resolve();
          return turn(ended.promise);
        },
      },
      [log],
    );
    await chats.answer("chat-say", {
      project: log.project,
      thread: bed.thread,
      text: "Sort the seeds",
    });
    await started.promise;
    await expect(
      chats.answer("chat-call", {
        project: log.project,
        thread: bed.thread,
        tool: "say",
        text: "",
      }),
    ).resolves.toMatchObject({ error: expect.stringContaining("credential") });
    ended.resolve(null);
  });

  test("the terms are read, and the person changes and confirms them, through the desk", async () => {
    const { log } = garden();
    const word = log.put({
      kind: "call",
      by: "session",
      tool: "term",
      word: "tray",
      means: "A flat box.",
      from: [],
    }).id;
    const chats = desk({}, [log]);
    const body = { project: log.project };
    await chats.answer("chat-term-confirm", { ...body, term: word });
    await expect(chats.answer("chat-terms", body)).resolves.toMatchObject([
      { id: word, settledBy: "you" },
    ]);
    await chats.answer("chat-term", { ...body, term: word, means: "A lidded box." });
    await expect(chats.answer("chat-terms", body)).resolves.toMatchObject([
      { word: "tray", means: "A lidded box." },
    ]);
  });

  test("a message to a plan's chat carries the step of the chat it was written in, and none that is not a step", async () => {
    const { log, bed } = garden();
    const chats = desk({ seeders: new Map([[log.project, seeder()]]) }, [log]);
    const say = (text: string, step?: string) =>
      chats.answer("chat-say", {
        project: log.project,
        thread: bed.thread,
        text,
        ...(step === undefined ? {} : { step }),
      });
    await say("In the contract chat", "contract");
    await say("In some other chat", "elsewhere");
    await say("In no chat");
    const said = (text: string) =>
      bed.events.find((event) => event.kind === "message" && event.text === text);
    expect(said("In the contract chat")).toMatchObject({ step: "contract" });
    expect(said("In some other chat")).not.toHaveProperty("step");
    expect(said("In no chat")).not.toHaveProperty("step");
  });

  test("an answer to a proposal that a later one of the same operation and value replaced is refused", async () => {
    const { log, bed } = garden();
    approveContract(bed);
    row(bed);
    const old = propose(bed, "plan");
    const fresh = propose(bed, "plan");
    const chats = desk({ seeders: new Map([[log.project, seeder()]]) }, [log]);
    for (const accept of [true, false])
      await expect(
        chats.answer("chat-act", { project: log.project, item: old, accept }),
      ).rejects.toThrow("A newer proposal replaced this one");
    expect(
      bed.events.some(
        (event) => event.kind === "call" && event.tool === "answer" && event.proposal === old,
      ),
    ).toBe(false);
    expect(fresh).not.toBe(old);
  });
});
