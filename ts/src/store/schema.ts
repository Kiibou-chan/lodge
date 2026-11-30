import { Database } from "bun:sqlite";
import { type Generated, Kysely, SqliteDialect } from "kysely";
import { LodgeError } from "#app";

interface EventsTable {
  seq: Generated<number>;
  project: string;
  at: string;
  actor: string;
  kind: string;
  path: string | null;
  body: Uint8Array;
  message: Uint8Array | null;
}
interface HeadsTable {
  project: string;
  rev: number;
}
interface FilesTable {
  project: string;
  path: string;
  body: Uint8Array;
  seq: number;
}
interface MembersTable {
  project: string;
  person: string;
  role: string;
}
interface HeldTable {
  seq: number;
  project: string;
  person: string;
  at: string;
  body: Uint8Array;
  state: string;
}
interface WorkThreadsTable {
  project: string;
  id: string;
  about: string;
  body: Uint8Array;
  seq: number;
  cursors: string;
  session: string | null;
  options: string | null;
  writers: string;
}
interface ArtefactsTable {
  project: string;
  id: string;
  version: number;
  task: string;
  name: string;
  kind: string;
  media_type: string;
  size: number;
  sha256: string;
  actor: string;
  at: string;
  seq: number;
}
interface StartItemsTable {
  project: string;
  id: number;
  kind: string;
  task: string;
  agent: string;
  starter: string;
  root: string;
  session: string | null;
  reason: string | null;
  person: string;
  at: string;
  state: string;
  step: string | null;
  role: string | null;
}
interface AccountRow {
  id: string;
  body: Uint8Array;
  seq: number;
}
export interface Tables {
  setup: AccountRow;
  setup_codes: AccountRow;
  passkeys: AccountRow;
  sessions: AccountRow;
  tokens: AccountRow;
  machine_codes: AccountRow;
  machines: AccountRow;
  server_values: AccountRow;
  project_settings: AccountRow;
  held: HeldTable;
  events: EventsTable;
  heads: HeadsTable;
  files: FilesTable;
  members: MembersTable;
  tasks: {
    project: string;
    id: string;
    created: number;
    body: Uint8Array;
    session: string | null;
  };
  work_threads: WorkThreadsTable;
  runs: { project: string; id: string; task: string; created: number; body: Uint8Array };
  artefacts: ArtefactsTable;
  placements: {
    project: string;
    session: string;
    machine: string;
    root: string;
    thread: string;
    cloud: string | null;
    created: number;
    body: Uint8Array;
  };
  starts_settings: { project: string; value: string; seq: number };
  start_items: StartItemsTable;
  workflows: { project: string; kind: string; seq: number; body: Uint8Array };
  step_positions: { project: string; task: string; body: Uint8Array };
  claim_checks: { project: string; seq: number; task: string; body: Uint8Array };
  process_settings: { project: string; body: Uint8Array };
}
export interface LodgeDatabase {
  readonly db: Kysely<Tables>;
  close(): Promise<void>;
}
const MIGRATIONS = [
  `
create table events(seq integer primary key autoincrement, project text not null,
  at text not null, actor text not null, kind text not null, path text, body blob not null, message blob);
create trigger events_no_replace before insert on events
  when exists (select 1 from events where seq = new.seq) begin
  select raise(abort, 'events are append-only'); end;
create trigger events_no_update before update on events begin
  select raise(abort, 'events are append-only'); end;
create trigger events_no_delete before delete on events begin
  select raise(abort, 'events are append-only'); end;
create table heads(project text primary key, rev integer not null);
create table files(project text not null, path text not null, body blob not null,
  seq integer not null, primary key(project, path));
create table members(project text not null, person text not null, role text not null,
  primary key(project, person));
`,
  `create table held(seq integer primary key, project text not null, person text not null,
    at text not null, body blob not null, state text not null);`,
  `create table setup(id text primary key, body blob not null, seq integer not null);
create table setup_codes(id text primary key, body blob not null, seq integer not null);
create table passkeys(id text primary key, body blob not null, seq integer not null);
create table sessions(id text primary key, body blob not null, seq integer not null);
create table tokens(id text primary key, body blob not null, seq integer not null);
create table project_settings(id text primary key, body blob not null, seq integer not null);
insert into project_settings(id, body, seq)
  select project, cast('{}' as blob), max(seq) from events where kind = 'project' group by project;`,
  `create table tasks(project text not null, id text not null, created integer not null,
    body blob not null, primary key(project, id));`,
  `create table work_threads(project text not null, id text not null, about text not null,
  body blob not null, seq integer not null, cursors text not null, session text, options text,
  primary key(project, id));`,
  `create table runs(project text not null, id text not null, task text not null,
    created integer not null, body blob not null, primary key(project, id));
alter table tasks add column session text;`,
  `create table artefacts(project text not null, id text not null, version integer not null,
  task text not null, name text not null, kind text not null, media_type text not null,
  size integer not null, sha256 text not null, actor text not null, at text not null,
  seq integer not null, primary key(project, id, version));`,
  `alter table work_threads add column writers text not null default '[]';
  update work_threads set writers = (select json_group_array(null) from json_each(cursors));`,
  `create table machine_codes(id text primary key, body blob not null, seq integer not null);
create table machines(id text primary key, body blob not null, seq integer not null);`,
  `create table placements(project text not null, session text not null, machine text not null,
  root text not null, thread text not null, cloud text, created integer not null,
  body blob not null, primary key(project, session));
create table starts_settings(project text primary key, value text not null, seq integer not null);`,
  `create table start_items(project text not null, id integer not null, kind text not null,
  task text not null, agent text not null, starter text not null, root text not null,
  session text, reason text, person text not null, at text not null, state text not null, primary key(project, id));`,
  "create table server_values(id text primary key, body blob not null, seq integer not null);",
  `create table workflows(project text not null, kind text not null, seq integer not null,
  body blob not null, primary key(project, kind, seq));
create table step_positions(project text not null, task text not null, body blob not null,
  primary key(project, task));
create table claim_checks(project text not null, seq integer not null, task text not null,
  body blob not null, primary key(project, seq));
create index claim_checks_task on claim_checks(project, task);
create table process_settings(project text primary key, body blob not null);`,
  "alter table start_items add column step text; alter table start_items add column role text;",
];
export async function openDatabase(path: string): Promise<LodgeDatabase> {
  const raw = new Database(path, { strict: true, create: true });
  try {
    raw.exec("PRAGMA busy_timeout=5000");
    const mode = (raw.query("PRAGMA journal_mode=WAL").get() as { journal_mode: string })
      .journal_mode;
    if (mode !== (path === ":memory:" ? "memory" : "wal"))
      throw new LodgeError(`the database at ${path} could not enter WAL mode`);
    raw
      .transaction(() => {
        const version = (raw.query("PRAGMA user_version").get() as { user_version: number })
          .user_version;
        if (version > MIGRATIONS.length)
          throw new LodgeError(
            `the database at ${path} has schema ${version}, newer than this lodge's ${MIGRATIONS.length}`,
          );
        for (const migration of MIGRATIONS.slice(version)) raw.exec(migration);
        raw.exec(`PRAGMA user_version=${MIGRATIONS.length}`);
      })
      .immediate();
  } catch (error) {
    raw.close();
    throw error;
  }
  const adapted = {
    close: () => raw.close(),
    prepare: (query: string) => {
      const statement = raw.prepare(query);
      return {
        reader: statement.columnNames.length > 0,
        all: (parameters: unknown[]) => statement.all(...(parameters as never[])),
        run: (parameters: unknown[]) => {
          const result = statement.run(...(parameters as never[]));
          return { changes: result.changes, lastInsertRowid: result.lastInsertRowid };
        },
        iterate: (parameters: unknown[]) => statement.iterate(...(parameters as never[])),
      };
    },
  };
  const db = new Kysely<Tables>({ dialect: new SqliteDialect({ database: adapted as never }) });
  return { db, close: () => db.destroy() };
}
