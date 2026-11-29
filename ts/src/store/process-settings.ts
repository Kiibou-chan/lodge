import type { Transaction } from "kysely";
import {
  type ActStamp,
  actorText,
  type Clock,
  Conflict,
  Forbidden,
  LodgeError,
  NotFound,
  processSettingsProblem,
  type Settings,
  stampOf,
  type Writer,
} from "#app";
import {
  ActKind,
  type ClaimCheck,
  decodeUtf8,
  FIXED_HOLD,
  type ProcessSettings,
  type StoredActRules,
} from "#core";
import { appendEvents, json } from "./events.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { stamped } from "./step-writes.ts";
import { ACT_RULES_SET, PROCESS_SET, type ProcessSetBody, settingsRow } from "./workflow-events.ts";

type Tx = Transaction<Tables>;
const DEFAULT_SETTINGS: ProcessSettings = {
  repository: null,
  remote: "origin",
  base: "main",
  silentAfter: 30,
};
function sameRules(stored: StoredActRules, read: StoredActRules): boolean {
  const kinds = Object.keys(stored);
  return (
    kinds.length === Object.keys(read).length &&
    kinds.every(
      (kind) => Object.hasOwn(read, kind) && read[kind as ActKind] === stored[kind as ActKind],
    )
  );
}
const KINDS: ReadonlySet<string> = new Set(Object.values(ActKind));
// The claim checks run under version from, or under a later version with its repository.
async function withdrawnFrom(
  tx: Tx,
  project: string,
  from: number,
): Promise<Pick<ProcessSetBody, "withdraw" | "withdrawnSettings">> {
  const versions = await tx
    .selectFrom("events")
    .select(["seq", "body"])
    .where("project", "=", project)
    .where("kind", "=", PROCESS_SET)
    .where("seq", ">=", from)
    .orderBy("seq", "asc")
    .execute();
  const bodies = versions.map((v) => ({
    seq: v.seq,
    ...(JSON.parse(decodeUtf8(v.body)) as ProcessSetBody),
  }));
  const repository = bodies[0]?.seq === from ? bodies[0].settings.repository : undefined;
  if (repository === undefined) throw new NotFound(`no settings version ${from}`);
  const same = new Set(
    bodies.filter((b) => b.settings.repository === repository).map((b) => b.seq),
  );
  const claims = await tx
    .selectFrom("claim_checks")
    .select(["seq", "body"])
    .where("project", "=", project)
    .orderBy("seq", "asc")
    .execute();
  const withdraw = claims
    .filter((row) => {
      const check = JSON.parse(decodeUtf8(row.body)) as ClaimCheck;
      return !check.withdrawn && same.has(check.settings);
    })
    .map((row) => row.seq);
  return { withdraw, withdrawnSettings: [...same] };
}
export class SqliteSettings implements Settings {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  async of(project: string): Promise<ProcessSettings & { readonly seq: number }> {
    const row = await this.database.db.transaction().execute((tx) => settingsRow(tx, project));
    return { ...(row.settings ?? DEFAULT_SETTINGS), seq: row.version };
  }
  async set(
    project: string,
    writer: Writer,
    settings: ProcessSettings,
    withdrawFrom: number | null,
    stamp: ActStamp | null,
    read?: ProcessSettings,
  ): Promise<(ProcessSettings & { readonly seq: number }) | "already"> {
    const problem = processSettingsProblem(settings);
    if (problem) throw new LodgeError(problem);
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      if (stamp !== null) {
        const row = await tx
          .selectFrom("held")
          .select("state")
          .where("project", "=", project)
          .where("seq", "=", stamp.seq)
          .executeTakeFirst();
        if (row?.state !== stamp.from) return "already";
      }
      const stored = (await settingsRow(tx, project)).settings ?? DEFAULT_SETTINGS;
      const keys = ["repository", "remote", "base", "silentAfter"] as const;
      if (read && keys.some((key) => stored[key] !== read[key]))
        throw new Conflict("the settings changed meanwhile; nothing was written");
      const withdrawal =
        withdrawFrom === null ? { withdraw: [] } : await withdrawnFrom(tx, project, withdrawFrom);
      const { repository, remote, base, silentAfter } = settings;
      const body: ProcessSetBody = {
        settings: { repository, remote, base, silentAfter },
        ...withdrawal,
      };
      const at = stampOf(this.clock.now());
      const seq = await appendEvents(tx, project, actorText(writer), at, [
        { kind: PROCESS_SET, path: null, body: json(body), message: null },
      ]);
      const enriched =
        stamp?.effect === undefined
          ? stamp
          : {
              ...stamp,
              effect: {
                ...stamp.effect,
                after: { ...(stamp.effect.after as Record<string, unknown>), settingsVersion: seq },
              },
            };
      await stamped(tx, project, writer, at, enriched, null);
      return { ...body.settings, seq };
    });
  }
  async acts(project: string): Promise<StoredActRules> {
    const row = await this.database.db.transaction().execute((tx) => settingsRow(tx, project));
    return row.acts;
  }
  // At once is refused for the kinds that widen an agent's own rights, whoever writes.
  async setActs(
    project: string,
    writer: Writer,
    read: StoredActRules,
    rules: StoredActRules,
    stamp: ActStamp | null,
  ): Promise<StoredActRules | "already"> {
    for (const [kind, rule] of Object.entries(rules)) {
      if (!KINDS.has(kind)) throw new LodgeError(`no act kind named ${kind}`);
      if (rule !== "hold" && rule !== "at-once")
        throw new LodgeError(`an act rule is hold or at-once, not ${rule}`);
      if (rule === "at-once" && FIXED_HOLD.has(kind as ActKind))
        throw new Forbidden(`${kind} is always held`);
    }
    return this.write(project, writer, stamp, async (tx) => {
      if (!sameRules((await settingsRow(tx, project)).acts, read))
        throw new Conflict("the act rules changed meanwhile; nothing was written");
      return { kind: ACT_RULES_SET, body: { acts: rules }, answer: rules };
    });
  }
  private async write<T>(
    project: string,
    writer: Writer,
    stamp: ActStamp | null,
    event: (tx: Tx) => Promise<{ kind: string; body: unknown; answer: T }>,
  ): Promise<T | "already"> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const at = stampOf(this.clock.now());
      if ((await stamped(tx, project, writer, at, stamp, null)) === "already") return "already";
      const { kind, body, answer } = await event(tx);
      await appendEvents(tx, project, actorText(writer), at, [
        { kind, path: null, body: json(body), message: null },
      ]);
      return answer;
    });
  }
}
