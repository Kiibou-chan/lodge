import type { Transaction } from "kysely";
import {
  type Clock,
  Conflict,
  chainOf,
  NotFound,
  type Placement,
  type Placements,
  type Run,
  stampOf,
} from "#app";
import { decodeUtf8 } from "#core";
import { appendEvents, json } from "./events.ts";
import { PLACED, placementOf, RELAYED, type Row, STARTED, stored } from "./placement-events.ts";
import { hasProject } from "./runs.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";

type Located = { readonly project: string; readonly placement: Placement };

// The live ones of rows: those whose session's run has not ended.
async function live(tx: Transaction<Tables>, rows: readonly (Row | Located)[]): Promise<Located[]> {
  const located = rows.map((r) =>
    "placement" in r ? r : { project: r.project, placement: placementOf(r) },
  );
  const sessions = located.map((l) => l.placement.session);
  if (sessions.length === 0) return [];
  const runs = await tx
    .selectFrom("runs")
    .select(["project", "id", "body"])
    .where("id", "in", sessions)
    .execute();
  const open = new Set(
    runs
      .filter((r) => (JSON.parse(decodeUtf8(r.body)) as Run).ended === null)
      .map((r) => `${r.project}\n${r.id}`),
  );
  return located.filter((l) => open.has(`${l.project}\n${l.placement.session}`));
}
export class SqlitePlacements implements Placements {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  private read<T>(run: (tx: Transaction<Tables>) => Promise<T>): Promise<T> {
    return this.database.db.transaction().execute(run);
  }
  private append(
    project: string,
    kind: string,
    body: unknown,
    check: (tx: Transaction<Tables>) => Promise<void>,
  ) {
    return this.read(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      await check(tx);
      await appendEvents(tx, project, "server", stampOf(this.clock.now()), [
        { kind, path: null, body: json(body), message: null },
      ]);
    });
  }
  private changed<B extends { readonly session: string }>(project: string, kind: string, body: B) {
    return this.append(project, kind, body, async (tx) => {
      if (!(await stored(tx, project, body.session)))
        throw new NotFound(`no placement for session ${body.session}`);
    });
  }
  async place(project: string, placement: Placement): Promise<void> {
    await this.append(project, PLACED, placement, async (tx) => {
      const { session } = placement;
      const run = await tx
        .selectFrom("runs")
        .select("id")
        .where("project", "=", project)
        .where("id", "=", session)
        .executeTakeFirst();
      if (!run) throw new NotFound(`no session named ${session}`);
      if (await stored(tx, project, session))
        throw new Conflict(`session ${session} is already placed`);
      const twins = await select(tx)
        .where("session", "=", session)
        .where("project", "!=", project)
        .execute();
      if ((await live(tx, twins)).length > 0)
        throw new Conflict(`session ${session} is live in another project; launch again`);
    });
  }
  async started(project: string, session: string, mode: string, cloud: string | null) {
    await this.append(project, STARTED, { session, mode, cloud }, async (tx) => {
      if (!(await stored(tx, project, session)))
        throw new NotFound(`no placement for session ${session}`);
      if (cloud === null) return;
      const rows = await select(tx)
        .where("project", "=", project)
        .where("cloud", "=", cloud)
        .where("session", "!=", session)
        .execute();
      const [holder] = await live(tx, rows);
      if (holder)
        throw new Conflict(
          `cloud session ${cloud} is already the cloud ID of session ${holder.placement.session}`,
        );
    });
  }
  async relayedUpTo(project: string, session: string, upTo: number) {
    await this.changed(project, RELAYED, { session, upTo });
  }
  private rows(where: (q: ReturnType<typeof select>) => ReturnType<typeof select>) {
    return this.read(async (tx) => live(tx, await where(select(tx)).execute()));
  }
  async ofSession(project: string, session: string) {
    return this.read(async (tx) => {
      const placement = await stored(tx, project, session);
      if (!placement) return null;
      return { ...placement, live: (await live(tx, [{ project, placement }])).length === 1 };
    });
  }
  async ofThread(project: string, thread: string) {
    const [found] = await this.rows((q) =>
      q.where("project", "=", project).where("thread", "=", thread),
    );
    return found?.placement ?? null;
  }
  liveOn(machine: string): Promise<readonly Located[]> {
    return this.rows((q) => q.where("machine", "=", machine));
  }
  async ofCloud(project: string, cloud: string) {
    const [found] = await this.rows((q) =>
      q.where("project", "=", project).where("cloud", "=", cloud),
    );
    return found?.placement ?? null;
  }
  async liveCloud(): Promise<readonly Located[]> {
    const all = await this.rows((q) => q);
    return all.filter((l) => l.placement.kind === "cloud");
  }
  async below(project: string, session: string): Promise<readonly Placement[]> {
    return this.read(async (tx) => {
      const all = (await select(tx).where("project", "=", project).execute()).map(placementOf);
      const found: Placement[] = [];
      let parents = new Set([session]);
      while (parents.size > 0) {
        const next = all.filter((p) => p.parent !== null && parents.has(p.parent));
        found.push(...next);
        parents = new Set(next.map((p) => p.session));
      }
      const kept = await live(
        tx,
        found.map((placement) => ({ project, placement })),
      );
      return kept.map((l) => l.placement);
    });
  }
  async onMachine(machine: string, session: string) {
    return this.read(async (tx) => {
      const [row] = await select(tx)
        .where("machine", "=", machine)
        .where("session", "=", session)
        .execute();
      if (!row) return null;
      const placement = placementOf(row);
      const kept = await live(tx, [row]);
      return { project: row.project, placement: { ...placement, live: kept.length === 1 } };
    });
  }
  async counts(project: string, session: string) {
    return this.read(async (tx) => {
      const all = (await select(tx).where("project", "=", project).execute()).map(placementOf);
      const { top, members } = chainOf(all, session);
      const located = members.map((placement) => ({ project, placement }));
      return {
        top,
        live: (await live(tx, located)).length,
        total: members.length,
        members: members.map((p) => p.session),
      };
    });
  }
}
function select(tx: Transaction<Tables>) {
  return tx.selectFrom("placements").selectAll().orderBy("created", "asc");
}
