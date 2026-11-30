import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "kysely";
import { Conflict, LodgeError, NotFound, person, Role } from "#app";
import { openDatabase, SqliteProjects, SqliteStore } from "#store";
import { FixedClock } from "../app/fakes.ts";
import { decision, filesOf, message, thread } from "../core/builders.ts";
import { events, setup } from "./support.ts";

test("create_writes_the_project_and_its_owner", async () => {
  const { database, projects } = await setup();
  expect(
    (await events(database)).map((e) => [
      e.kind,
      e.actor,
      JSON.parse(new TextDecoder().decode(e.body)),
    ]),
  ).toEqual([
    ["project", "author", { owner: "author", settings: {} }],
    ["member", "author", { person: "author", role: "owner" }],
  ]);
  expect(await projects.members("storage")).toEqual(new Map([["author", Role.OWNER]]));
  expect(projects.storeFor("storage", person("author"))).toBeInstanceOf(SqliteStore);
});
test("existing_project_conflicts", async () => {
  const { projects } = await setup();
  await expect(projects.create("storage", "bo")).rejects.toThrow(
    new Conflict("a project named storage exists"),
  );
});
test.each([
  ["Lodge", "author"],
  ["-x", "author"],
  ["x".repeat(64), "author"],
  ["other", "Ada"],
  ["other", "1ada"],
])("names_are_checked", async (project, owner) => {
  const { projects, database } = await setup();
  const before = await events(database);
  const expected =
    owner === "author"
      ? `${project} is not a project name: ^[a-z0-9][a-z0-9-]{0,62}$`
      : `${owner} is not a person's name: ^[a-z][a-z0-9-]{0,31}$`;
  await expect(projects.create(project, owner)).rejects.toThrow(new LodgeError(expected));
  expect(await events(database)).toEqual(before);
});
test("add_member_needs_a_new_name", async () => {
  const { projects, database } = await setup();
  await projects.addMember("storage", "bo", Role.MEMBER, person("author"));
  expect([...(await projects.members("storage"))]).toEqual([
    ["author", Role.OWNER],
    ["bo", Role.MEMBER],
  ]);
  expect((await events(database)).at(-1)?.actor).toBe("author");
  await expect(projects.addMember("storage", "bo", Role.OWNER, person("author"))).rejects.toThrow(
    "bo is a member of storage",
  );
  await expect(projects.addMember("storage", "Ada", Role.MEMBER, person("author"))).rejects.toThrow(
    LodgeError,
  );
});
test("unknown_project_is_not_found", async () => {
  const { projects, database, clock } = await setup();
  await expect(projects.members("unknown")).rejects.toThrow(
    new NotFound("no project named unknown"),
  );
  await expect(projects.addMember("unknown", "bo", Role.MEMBER, person("author"))).rejects.toThrow(
    NotFound,
  );
  await expect(new SqliteStore(database, "unknown", "author", clock).trees()).rejects.toThrow(
    NotFound,
  );
});
test("a_second_create_conflicts_across_connections", async () => {
  const folder = mkdtempSync(join(tmpdir(), "lodge-store-"));
  const a = await openDatabase(join(folder, "store.db"));
  const b = await openDatabase(join(folder, "store.db"));
  try {
    const clock = new FixedClock();
    await new SqliteProjects(a, clock).create("storage", "author");
    await expect(new SqliteProjects(b, clock).create("storage", "bo")).rejects.toThrow(Conflict);
  } finally {
    await a.close();
    await b.close();
    rmSync(folder, { recursive: true });
  }
});
test("a_name_used_as_a_role_cannot_join", async () => {
  const { store, projects, database } = await setup();
  await store.publish(
    (await store.trees())[0],
    filesOf(
      decision({ id: "d-aaaaaa", decidedBy: "reviewer" }),
      thread({ id: "q-aaaaaa", messages: [message({ by: "builder" })] }),
    ),
    "",
  );
  const before = await events(database);
  for (const [name, id] of [
    ["reviewer", "d-aaaaaa"],
    ["builder", "q-aaaaaa"],
  ] as const)
    await expect(
      projects.addMember("storage", name, Role.MEMBER, person("author")),
    ).rejects.toThrow(`${name} is a role in ${id}, so it cannot name a person`);
  expect(await events(database)).toEqual(before);
});

test("members_are_sorted_by_name", async () => {
  const { projects, database } = await setup();
  await projects.addMember("storage", "zoe", Role.MEMBER, person("author"));
  await projects.addMember("storage", "ada", Role.MEMBER, person("author"));
  await sql`PRAGMA reverse_unordered_selects = ON`.execute(database.db);
  expect([...(await projects.members("storage")).keys()]).toEqual(["ada", "author", "zoe"]);
});
test("store_for_attributes_events_to_its_actor", async () => {
  const { projects, database } = await setup();
  const store = projects.storeFor("storage", person("bo"));
  await store.publish((await store.trees())[0], new Map([["lodge/a", "text"]]), "write");
  expect((await events(database)).at(-1)?.actor).toBe("bo");
});
test.each(["server", "lodge"])("a_person_cannot_be_named_server_or_lodge %s", async (name) => {
  const { projects } = await setup();
  await expect(projects.addMember("storage", name, Role.MEMBER, person("author"))).rejects.toThrow(
    new LodgeError(
      `${name} is the name lodge writes its own acts under, so it cannot name a person`,
    ),
  );
  expect([...(await projects.members("storage")).keys()]).toEqual(["author"]);
});
test("a_project_whose_owner_is_already_named_server_keeps_working", async () => {
  const { projects } = await setup();
  await projects.create("legacy", "server");
  await projects.addMember("legacy", "bo", Role.MEMBER, person("server"));
  expect([...(await projects.members("legacy"))]).toEqual([
    ["bo", Role.MEMBER],
    ["server", Role.OWNER],
  ]);
});
