import { type ApiOptions, handler, hashSecret, issueToken, lodgesOver, withRunners } from "#api";
import { type Clock, workflowStartGate } from "#app";
import type { Timers } from "#core";
import { gitFacts } from "#git";
import {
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

import { projectRows } from "./rows.ts";

const SESSION = "prototype-session";
const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

const clock: Clock = {
  now: () => ({ epochMs: Date.now(), offsetMinutes: -new Date().getTimezoneOffset() }),
  sleep: (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000)),
};
const timers: Timers = {
  every(ms, run) {
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  },
  after(ms, run) {
    const id = setTimeout(run, ms);
    return () => clearTimeout(id);
  },
};
const random = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes));

export type World = Awaited<ReturnType<typeof openWorld>>;

// The real server over a database in memory, with `person` signed in already.
export async function openWorld(origin: string, person: string) {
  const database = await openDatabase(":memory:");
  const rows = projectRows(database.db);
  await rows.prepare(Date.now());
  const accounts = new SqliteAccounts(database, clock);
  const projects = new SqliteProjects(database, clock);
  const artefacts = new SqliteArtefacts(database, clock, taskPlace);
  await accounts.setUp({ origin, person, at: new Date().toISOString() });
  await accounts.startSession(hashSecret(SESSION), new Date(Date.now() + MONTH_MS).toISOString());
  const base: ApiOptions = {
    workflow: {
      workflows: new SqliteWorkflows(database, clock),
      positions: new SqlitePositions(database, clock),
      claims: new SqliteClaims(database, clock),
      settings: new SqliteSettings(database, clock),
    },
    facts: gitFacts,
    accounts,
    projects,
    runs: new SqliteRuns(database, clock),
    startItems: new SqliteStartItems(database, clock),
    tasks: tasksCheckingArtefacts(database, clock, artefacts, placeOnCreate(clock)),
    artefacts,
    lodgeFor: lodgesOver(projects, clock, { entropy: () => random(8) }),
    clock,
    random,
    version: "prototype",
    log: (text) => process.stderr.write(text),
  };
  const options = withRunners(base, {
    ...runnerStores(database, clock),
    timers,
    gate: workflowStartGate(base),
  });
  const fetch = handler(options);
  const request = (operation: string, body: unknown, headers: Record<string, string>) =>
    fetch(
      new Request(`${origin}/api/v1/${operation}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
    );
  return {
    person,
    options,
    rows,
    projects,
    // A call as the signed-in person, as the browser's cookie would make it.
    asPerson: (operation: string, body: unknown) =>
      request(operation, body, { Cookie: `lodge_session=${SESSION}`, Origin: origin }),
    // A call as an agent holding `secret`, a project or session token.
    asAgent: (operation: string, body: unknown, secret: string) =>
      request(operation, body, { Authorization: `Bearer ${secret}` }),
    async createProject(name: string) {
      await projects.create(name, person);
      return (await issueToken(options, name, "prototype seed", null)).secret;
    },
  };
}
