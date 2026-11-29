import { expect } from "bun:test";
import { type LodgeDatabase, rebuild } from "#store";

// Historical events are appended unchanged, before the live workflow writes begin.
export async function legacyEvents(database: LodgeDatabase) {
  const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
  async function append(kind: string, body: Uint8Array) {
    const row = await database.db
      .insertInto("events")
      .values({
        project: "work",
        kind,
        body,
        actor: "agent planner",
        path: null,
        message: null,
        at: "2026-10-29T09:30:00+01:00",
      })
      .returning("seq")
      .executeTakeFirstOrThrow();
    return row.seq;
  }
  await append(
    "run-started",
    encode({
      change: "started",
      id: "r-01d000",
      task: "k-01d000",
      agent: "planner",
      token: "t-01d000",
    }),
  );
  await append(
    "run-reported",
    encode({ change: "usage", id: "r-01d000", claudeSession: null, usage: "unknown" }),
  );
  const start = await append(
    "run-start-waiting",
    encode({
      task: "k-01d000",
      agent: "claude-code",
      starter: "person",
      root: "k-01d000",
      session: null,
      reason: "no-runner",
      person: "author",
    }),
  );
  const held = await append(
    "held",
    encode({
      kind: "message",
      person: "author",
      by: "planner",
      operation: "ask",
      ref: "k-01d000",
      raises: "question",
      text: "Keep the historical draft?",
      where: "chat",
      when: "2026-10-29",
    }),
  );
  await append(
    "held",
    encode({
      kind: "add",
      person: "author",
      by: "planner",
      importing: false,
      attachments: [],
      message: "Historical decision draft",
      drafts: [
        [
          "decision.md",
          '---\nkind: decision\ntitle: Keep the draft\nscope: process\ndecided_by: author\nquote: {text: "Keep the draft.", where: chat, when: "2026-10-29"}\nchanges: []\n---\nKeep the draft.\n',
        ],
      ],
    }),
  );
  const bytes = new TextEncoder().encode("No findings.");
  const header = encode({
    id: "a-01d000",
    task: "k-01d000",
    name: "old-review.md",
    kind: "review",
    mediaType: "text/markdown",
    sha256: new Bun.CryptoHasher("sha256").update(bytes).digest("hex"),
  });
  const body = new Uint8Array(4 + header.length + bytes.length);
  new DataView(body.buffer).setUint32(0, header.length);
  body.set(header, 4);
  body.set(bytes, 4 + header.length);
  await append("artefact-uploaded", body);
  await rebuild(database);
  return { held, start };
}

// Include every projection, with deterministic row order and the original binary bodies.
export async function snapshot(database: LodgeDatabase) {
  const tables = [
    "setup",
    "setup_codes",
    "passkeys",
    "sessions",
    "tokens",
    "machine_codes",
    "machines",
    "server_values",
    "project_settings",
    "held",
    "heads",
    "files",
    "members",
    "tasks",
    "work_threads",
    "runs",
    "artefacts",
    "placements",
    "starts_settings",
    "start_items",
    "workflows",
    "step_positions",
    "claim_checks",
    "process_settings",
  ] as const;
  const schema = await database.db.introspection.getTables();
  expect(
    schema
      .map((t) => t.name)
      .filter((name) => name !== "events")
      .sort(),
  ).toEqual([...tables].sort());
  const result: Record<string, unknown> = {};
  for (const table of tables) {
    const rows = await database.db.selectFrom(table).selectAll().execute();
    result[table] = rows.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  return result;
}
