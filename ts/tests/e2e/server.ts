import { expect } from "bun:test";
import { type ApiOptions, handler, issueSetupCode, lodgesOver, withRunners } from "#api";
import { type Approved, agent, type Clock, type GitFacts, type Now } from "#app";
import { fromWire } from "#cli";
import {
  type LodgeDatabase,
  openDatabase,
  placeOnCreate,
  runnerStores,
  SqliteAccounts,
  SqliteArtefacts,
  SqliteClaims,
  SqlitePositions,
  SqliteProjects,
  SqliteRuns,
  SqliteSettings,
  SqliteStartItems,
  SqliteWorkflows,
  taskPlace,
  tasksCheckingArtefacts,
} from "#store";
import { SoftAuthenticator } from "../api/authenticator.ts";
import { CountingIds, START } from "../app/fakes.ts";
import { FakeTimers } from "../runner/fake-timers.ts";
export interface TestClock extends Clock {
  minutes(): void;
  standStill(): void;
  readonly slept: number[];
}
export interface TestServer {
  readonly options: ApiOptions;
  readonly database: LodgeDatabase;
  person(op: string, body: unknown): Promise<unknown>;
  readonly fetch: (request: Request) => Promise<Response>;
  fetchAsPerson(request: Request): Promise<Response>;
  readonly origin: string;
  readonly token: string;
  readonly clock: TestClock;
  approve(project: string, seq: number): Promise<readonly string[]>;
  waitingAcross(): Promise<readonly Record<string, unknown>[]>;
  handEdit(project: string, files: Readonly<Record<string, string>>): Promise<void>;
  stored(project: string, path: string): Promise<string | null>;
  paths(project: string): Promise<readonly string[]>;
  // A task under id in project, the project made first when it does not exist.
  task(project: string, id: string, title: string): Promise<void>;
  // A session started by the person, with the token shown once.
  startSession(
    project: string,
    task: string,
    agent: string,
  ): Promise<{ id: string; token: string }>;
}
export async function testServer(workflows = false, facts?: GitFacts): Promise<TestServer> {
  let at = START.epochMs,
    moving = false;
  const slept: number[] = [];
  const clock: TestClock = {
    slept,
    now(): Now {
      if (moving) at += 60000;
      return { epochMs: at, offsetMinutes: 60 };
    },
    async sleep(seconds) {
      slept.push(seconds);
      at += seconds * 1000;
    },
    minutes() {
      at = START.epochMs;
      moving = true;
    },
    standStill() {
      at = START.epochMs + 250;
      moving = false;
    },
  };
  const database = await openDatabase(":memory:");
  const accounts = new SqliteAccounts(database, clock),
    projects = new SqliteProjects(database, clock);
  const origin = "https://lodge.test";
  await accounts.setUp({ origin, person: "author", at: "2026-10-29T09:30:00+01:00" });
  let random = 0;
  const artefacts = new SqliteArtefacts(database, clock, taskPlace);
  const tasks = tasksCheckingArtefacts(
    database,
    clock,
    artefacts,
    workflows ? placeOnCreate(clock) : null,
  );
  const base: ApiOptions = {
    ...(facts ? { facts } : {}),
    ...(workflows
      ? {
          workflow: {
            workflows: new SqliteWorkflows(database, clock),
            positions: new SqlitePositions(database, clock),
            claims: new SqliteClaims(database, clock),
            settings: new SqliteSettings(database, clock),
          },
        }
      : {}),
    accounts,
    projects,
    tasks,
    runs: new SqliteRuns(database, clock),
    startItems: new SqliteStartItems(database, clock),
    artefacts,
    clock,
    lodgeFor: lodgesOver(projects, clock, new CountingIds()),
    random: (n) => {
      const value = ++random;
      return workflows
        ? Uint8Array.from({ length: n }, (_, i) => Math.floor(value / 32 ** i) % 32)
        : new Uint8Array(n).fill(value);
    },
    version: "0.3.0",
    log: () => {},
  };
  const options: ApiOptions = withRunners(base, {
    ...runnerStores(database, clock),
    timers: new FakeTimers(),
  });
  const fetch = handler(options);
  let cookie = "";
  async function person(op: string, body: unknown) {
    const response = await fetch(
      new Request(`${origin}/api/v1/${op}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie },
        body: JSON.stringify(body),
      }),
    );
    const answer = (await response.json()) as { result: unknown };
    expect(response.status, JSON.stringify(answer)).toBe(200);
    const set = response.headers.get("Set-Cookie");
    if (set) cookie = set.split(";")[0] ?? "";
    return fromWire(answer.result);
  }
  const setupCode = await issueSetupCode(options),
    auth = new SoftAuthenticator();
  const registration = (await person("register-options", { setupCode })) as { challenge: string };
  await person("register", { setupCode, response: await auth.create(registration.challenge) });
  const issued = (await person("token-issue", { project: "work", label: "test", role: null })) as {
    secret: string;
  };
  clock.minutes();
  const store = (project: string) => projects.storeFor(project, agent("hand"));
  return {
    options,
    database,
    person,
    fetch,
    fetchAsPerson(request) {
      const headers = new Headers(request.headers);
      headers.delete("Authorization");
      headers.set("Cookie", cookie);
      headers.set("Origin", origin);
      return fetch(new Request(request, { headers }));
    },
    origin,
    token: issued.secret,
    clock,
    async approve(project, seq) {
      const approved = (await person("approve", { project, seq })) as Approved;
      if (approved.kind === "act") throw new Error(`seq ${seq} is an act`);
      const result = approved.kind === "add" ? approved.added : approved.written;
      expect(result.outcome).toBe("published");
      return result.ids;
    },
    async waitingAcross() {
      return (await person("waiting-across", {})) as Record<string, unknown>[];
    },
    async handEdit(project, files) {
      const s = store(project);
      const [current] = await s.trees();
      expect(await s.publish(current, new Map(Object.entries(files)), "hand edit")).toBe(
        "published",
      );
    },
    async stored(project, path) {
      const s = store(project);
      if (path.startsWith("lodge/attachments/"))
        return (await s.attachmentTexts()).get(path) ?? null;
      return (await s.trees())[0].files.get(path) ?? null;
    },
    async task(project, id, title) {
      if (!(await projects.names()).includes(project)) await projects.create(project, "author");
      await tasks.change(project, agent("hand"), {
        change: "created",
        id,
        title,
        text: "",
        kind: "task",
        parent: null,
        assignee: null,
        step: "",
        builtFrom: null,
      });
    },
    async startSession(project, task, agent) {
      const started = (await person("session-start", { project, task, agent })) as {
        session: { id: string };
        token: string;
      };
      return { id: started.session.id, token: started.token };
    },
    async paths(project) {
      const s = store(project);
      return [...(await s.trees())[0].files.keys(), ...(await s.attachmentTexts()).keys()].sort();
    },
  };
}
