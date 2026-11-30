import {
  type ActHistory,
  type ActStamp,
  type Clock,
  CommitOutcome,
  committed,
  gate,
  type Held,
  type HeldDraft,
  type HeldState,
  LodgeError,
  lodgePathProblem,
  NotFound,
  PublishOutcome,
  type Store,
  stampOf,
  type WorkItem,
  type WorkThreadRow,
  type WorkThreadWrite,
} from "#app";
import { ATTACHMENTS, decodeUtf8, encodeUtf8, type Tree, threadPath, ValueError } from "#core";
import { ACT_HELD } from "./act-events.ts";
import { actHistoryOf } from "./act-history.ts";
import { stampAct } from "./act-stamps.ts";
import { artefactHead } from "./artefact-events.ts";
import { appendEvents, json } from "./events.ts";
import { openHold, readTree, touchHead } from "./read-tree.ts";
import { runRow } from "./run-events.ts";
import type { LodgeDatabase } from "./schema.ts";
import { taskRow } from "./task-events.ts";
import {
  holdsWorkThread,
  WORK_APPROVED,
  WORK_DECLINED,
  WORK_HELD,
  WORK_THREAD,
  type WorkThreadBody,
} from "./work-thread-events.ts";
export class SqliteStore implements Store {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly project: string,
    private readonly actor: string,
    private readonly clock: Clock,
  ) {}
  async hold(held: HeldDraft): Promise<number> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, this.project)))
        throw new NotFound(`no project named ${this.project}`);
      const kind =
        held.kind === "act"
          ? ACT_HELD
          : (await holdsWorkThread(tx, this.project, held))
            ? WORK_HELD
            : "held";
      return appendEvents(tx, this.project, this.actor, stampOf(this.clock.now()), [
        { kind, path: null, body: json(held), message: null },
      ]);
    });
  }
  async workItem(id: string): Promise<WorkItem | null> {
    return this.database.db.transaction().execute(async (tx) => {
      const task = await taskRow(tx, this.project, id);
      if (task) {
        const row = await tx
          .selectFrom("tasks")
          .select("session")
          .where("project", "=", this.project)
          .where("id", "=", id)
          .executeTakeFirst();
        return {
          id,
          title: task.title,
          parent: task.parent,
          creator: row?.session ?? null,
          step: task.step,
        };
      }
      const run = await runRow(tx, this.project, id);
      if (run)
        return {
          id,
          title: `${run.agent} session on ${run.task}`,
          parent: null,
          creator: null,
          step: null,
        };
      const artefact = await artefactHead(tx, this.project, id);
      if (!artefact) return null;
      return { id, title: artefact.name, parent: artefact.task, creator: null, step: null };
    });
  }
  async workThreads(about?: string): Promise<readonly WorkThreadRow[]> {
    let query = this.database.db
      .selectFrom("work_threads")
      .selectAll()
      .where("project", "=", this.project);
    if (about !== undefined) query = query.where("about", "=", about);
    const rows = await query.orderBy("id", "asc").execute();
    return rows.map((row) => ({
      id: row.id,
      about: row.about,
      text: decodeUtf8(row.body),
      seq: row.seq,
      cursors: JSON.parse(row.cursors) as number[],
      writers: JSON.parse(row.writers) as (string | null)[],
      session: row.session,
      options: row.options === null ? null : (JSON.parse(row.options) as string[]),
    }));
  }
  async publishWorkThread(
    write: WorkThreadWrite,
    message: string,
    approves: number | null = null,
    stamp?: ActStamp,
  ): Promise<PublishOutcome> {
    const { id, base } = write;
    const body: WorkThreadBody = {
      id,
      about: write.about,
      text: write.text,
      messages: write.messages,
      session: write.session ?? null,
      options: write.options ?? null,
    };
    let encoded: Uint8Array;
    try {
      encoded = json(body);
    } catch (error) {
      if (!(error instanceof ValueError)) throw error;
      throw new LodgeError(`${id}: ${error.message}`);
    }
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, this.project)))
        throw new NotFound(`no project named ${this.project}`);
      const stored = await tx
        .selectFrom("work_threads")
        .select("body")
        .where("project", "=", this.project)
        .where("id", "=", id)
        .executeTakeFirst();
      if ((stored ? decodeUtf8(stored.body) : null) !== base) return PublishOutcome.REJECTED;
      const record = await tx
        .selectFrom("files")
        .select("path")
        .where("project", "=", this.project)
        .where("path", "=", threadPath(id))
        .executeTakeFirst();
      if (record) return PublishOutcome.REJECTED;
      if (approves !== null && !(await openHold(tx, this.project, approves)))
        return PublishOutcome.REJECTED;
      const at = stampOf(this.clock.now());
      if (stamp && (await stampAct(tx, this.project, this.actor, at, stamp, null)) === "already")
        return PublishOutcome.ALREADY;
      await appendEvents(tx, this.project, this.actor, at, [
        { kind: WORK_THREAD, path: null, body: encoded, message },
      ]);
      if (approves !== null)
        await appendEvents(tx, this.project, this.actor, at, [
          { kind: WORK_APPROVED, path: null, body: json({ held: approves }), message: null },
        ]);
      return PublishOutcome.PUBLISHED;
    });
  }
  async held(): Promise<readonly Held[]> {
    const rows = await this.database.db
      .selectFrom("held")
      .selectAll()
      .where("project", "=", this.project)
      .where("state", "in", ["open", "flagged"])
      .orderBy("seq", "asc")
      .execute();
    return rows.map((row) => ({
      ...(JSON.parse(decodeUtf8(row.body)) as HeldDraft),
      seq: row.seq,
      at: row.at,
      state: row.state as HeldState,
    }));
  }
  async mark(stamp: ActStamp, reason: string | null): Promise<"done" | "already"> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, this.project)))
        throw new NotFound(`no project named ${this.project}`);
      return stampAct(tx, this.project, this.actor, stampOf(this.clock.now()), stamp, reason);
    });
  }
  async actHistory(): Promise<readonly ActHistory[]> {
    return actHistoryOf(this.database, this.project);
  }
  async decline(seq: number, reason: string): Promise<void> {
    await this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, this.project)))
        throw new NotFound(`no project named ${this.project}`);
      const held = await openHold(tx, this.project, seq);
      if (!held) throw new NotFound(`nothing is held under number ${seq}`);
      if ((JSON.parse(decodeUtf8(held.body)) as HeldDraft).kind === "act")
        throw new LodgeError(`${seq} is an act, settled by its own events; nothing was written`);
      const work = await holdsWorkThread(tx, this.project, JSON.parse(decodeUtf8(held.body)));
      await appendEvents(tx, this.project, this.actor, stampOf(this.clock.now()), [
        {
          kind: work ? WORK_DECLINED : "declined",
          path: null,
          body: json({ held: seq, reason }),
          message: null,
        },
      ]);
    });
  }
  async trees(): Promise<readonly [Tree, Tree]> {
    return this.database.db.transaction().execute(async (tx) => {
      const current = await readTree(tx, this.project);
      return [current, current] as const;
    });
  }
  async attachmentTexts(): Promise<ReadonlyMap<string, string>> {
    const rows = await this.database.db
      .selectFrom("files")
      .selectAll()
      .where("project", "=", this.project)
      .where("path", ">=", ATTACHMENTS)
      .where("path", "<", "lodge/attachments0")
      .execute();
    return new Map(rows.map((row) => [row.path, decodeUtf8(row.body)]));
  }
  async freshness() {
    return null;
  }
  async gate(current: Tree) {
    return gate({ published: current, checked: [["", current]] });
  }
  async commit(_paths: readonly string[], _message: string) {
    return committed({
      outcome: CommitOutcome.FAILED,
      detail: "the server keeps no checkout; its writes are published at once",
    });
  }
  async publish(
    base: Tree,
    writes: ReadonlyMap<string, string>,
    message: string,
    approves: number | null = null,
    stamp?: ActStamp,
  ): Promise<PublishOutcome> {
    if (base.rev === null || String(Number(base.rev)) !== base.rev) return PublishOutcome.REJECTED;
    const events: { kind: string; path: string; body: Uint8Array; message: string }[] = [];
    for (const path of writes.keys()) {
      const problem = lodgePathProblem(path);
      if (problem !== null) throw new LodgeError(problem);
      if (base.attachments.has(path))
        throw new LodgeError(`${path} is an attachment, and lodge never overwrites an attachment`);
    }
    for (const path of writes.keys()) {
      if (/\p{Cs}/u.test(path))
        throw new LodgeError(`${path}: a path holding a lone surrogate cannot be stored`);
    }
    for (const [path, text] of writes) {
      if (
        path.startsWith("lodge/decisions/") &&
        base.files.has(path) &&
        base.files.get(path) !== text
      )
        throw new LodgeError(
          `${path} is a published decision, and lodge never rewrites a decision`,
        );
    }
    for (const [path, text] of writes) {
      try {
        events.push({ kind: "file", path, body: encodeUtf8(text), message });
      } catch (error) {
        if (!(error instanceof ValueError)) throw error;
        throw new LodgeError(`${path}: ${error.message}`);
      }
    }
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, this.project, Number(base.rev)))) return PublishOutcome.REJECTED;
      if (approves !== null) {
        const held = await openHold(tx, this.project, approves);
        if (!held) return PublishOutcome.REJECTED;
      }
      const at = stampOf(this.clock.now());
      if (stamp && (await stampAct(tx, this.project, this.actor, at, stamp, null)) === "already")
        return PublishOutcome.ALREADY;
      await appendEvents(tx, this.project, this.actor, at, events);
      if (approves !== null)
        await appendEvents(tx, this.project, this.actor, at, [
          { kind: "approved", path: null, body: json({ held: approves }), message: null },
        ]);
      return PublishOutcome.PUBLISHED;
    });
  }
}
