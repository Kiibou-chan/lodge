import { existsSync } from "node:fs";
import { plansOf, stepsOf } from "../shared/plans.ts";
import index from "../web/index.html";
import { buildPermissions } from "./builds/approved.ts";
import { judgeAsk } from "./builds/checks/ask.ts";
import { checkSettings } from "./builds/checks/settings.ts";
import { buildDesk } from "./builds/desk.ts";
import { copyPath } from "./builds/git.ts";
import { buildJournal } from "./builds/journal.ts";
import { mergeAgent } from "./builds/mergeAgent.ts";
import { buildPages } from "./builds/pages.ts";
import { askClaude, askCommand, noting } from "./chats/asking.ts";
import { buildHands, toldOf, turnKindOf, turnPlanOf } from "./chats/buildChat.ts";
import { checkers } from "./chats/checkers.ts";
import { chatDesk } from "./chats/desk.ts";
import { roadmapJudge } from "./chats/judge.ts";
import { chatKeep } from "./chats/keep.ts";
import { threadKey } from "./chats/log.ts";
import { planJudge } from "./chats/planJudge.ts";
import { runTurn } from "./chats/runner.ts";
import { initialChats } from "./chats/seed.ts";
import { codeRuleDesk, codeRuleKeep } from "./codeRules/desk.ts";
import { debugDesk } from "./debug/desk.ts";
import { debugKeep } from "./debug/keep.ts";
import { decisionDesk } from "./decisions.ts";
import { drawingDesk } from "./drawings/desk.ts";
import { folderDesk } from "./folders/desk.ts";
import { folderKeep } from "./folders/keep.ts";
import { postOperation } from "./folders/postOperation.ts";
import { traceOperation } from "./folders/traceOperation.ts";
import { laneDesk } from "./lanes/desk.ts";
import { markDesk } from "./marks.ts";
import { optionDesk } from "./options/desk.ts";
import { optionKeep } from "./options/keep.ts";
import { preferenceDesk } from "./preferences/desk.ts";
import { preferenceKeep } from "./preferences/keep.ts";
import { questionRuleDesk } from "./questions/rule.ts";
import { compareDesk } from "./runs/compare.ts";
import { runDesk } from "./runs/desk.ts";
import { runKeep } from "./runs/keep.ts";
import { sampleDesk } from "./samples.ts";
import { sectionDesk } from "./sections/desk.ts";
import { sectionKeep } from "./sections/keep.ts";
import { seedProject } from "./seed/agent.ts";
import { seed } from "./seed/index.ts";
import { servedAt } from "./servedAt.ts";
import { sessionDesk } from "./sessions/desk.ts";
import { runAsSession } from "./sessions/runs.ts";
import { FOLDER_TEXT, LIST_TEXT } from "./sessionTexts.ts";
import { sessionSettings } from "./settings/sessions.ts";
import { takeBackDesk } from "./takeback/desk.ts";
import { talkCheck, talkMissed } from "./talk/check.ts";
import { seatClaude } from "./talk/seat.ts";
import { timelineDesk } from "./timeline/desk.ts";
import { waitDesk } from "./waits/desk.ts";
import { openWorld } from "./world.ts";
import { writingDesk } from "./writing/desk.ts";

const port = Number(process.env["PORT"] ?? 4600);
const origin = `http://localhost:${port}`;
const world = await openWorld(origin, "mira");
const served = servedAt();
const marks = markDesk();
const keep = chatKeep();
const seeded = await seed(world, new Set((await keep.all()).map((kept) => kept.project)));
const samples = sampleDesk(seeded.tasks);
const sessions = sessionDesk(seeded.sessions);
// Who answers the checks: the model beside a real session, or a command given in its place.
const standIn = process.env["LODGE_PROTO_ASK"];
const debug = debugDesk(debugKeep);
const journal = buildJournal();
const runs = runDesk({ keep: runKeep(), journal, events: (project) => chats.events(project) });
const checked = (asked: Parameters<Parameters<typeof noting>[1]>[0]) => {
  debug.noteHere({ kind: "check", ...asked });
  if (!standIn)
    runs.checked(debug.here(), settings.ranWith("checks", { project: debug.here() }), asked);
};
const settings = await sessionSettings((project) => chats.events(project));
const withoutMe = settings.without;
const checkAsk = standIn
  ? noting(askCommand(standIn.split(" ")), checked)
  : process.env["LODGE_PROTO_SESSION"] === "claude"
    ? askClaude(checked, () => settings.ranWith("checks", { project: debug.here() }))
    : null;
const live = process.env["LODGE_PROTO_SESSION"] === "claude";
const preferences = preferenceDesk({
  kept: await preferenceKeep.all(),
  save: preferenceKeep.save,
  ask: checkAsk ?? undefined,
  live,
});
// The author's working preferences as a session's instructions end with them.
const preferenceText = (project: string) => {
  const lines = preferences
    .inForce(project)
    .map(
      (each) =>
        `- ${each.id} (${each.scope === "all" ? "all projects" : "this project"}): ${each.text}`,
    );
  return lines.length > 0 ? `\n\n## The author's working preferences\n\n${lines.join("\n")}\n` : "";
};
const options = optionDesk({ kept: await optionKeep.all(), save: optionKeep.save });
const codeRules = codeRuleDesk(await codeRuleKeep.read(), codeRuleKeep.save);
const folders = folderDesk({
  kept: await folderKeep.all(),
  save: folderKeep.save,
  noted: (project, how, text) => chats.lookedUp(project, how, text),
});
const chats = chatDesk(
  {
    build: buildHands(() => builds, withoutMe),
    seeders: seeded.seeders,
    create: (name) => seedProject(world, name),
    rename: marks.rename,
    label: marks.label,
    rows: world.rows,
    keep,
    person: (operation, body) => ask(operation, body).catch(() => null),
    // A real session answers in the chats only where the prototype is started to.
    ...(live
      ? {
          seat: seatClaude(),
          runTurn: (project, input, from, heard, note, thread, step) => {
            const files = folders.has(project);
            // The list of what is still to ask is the project chat's.
            const list = thread === null && options.on("askList");
            const more =
              preferenceText(project) +
              (files ? FOLDER_TEXT : "") +
              (list ? LIST_TEXT : "") +
              (thread === null || turnKindOf(thread) === "coordinator"
                ? ""
                : codeRules.plannerText(project));
            const ran = settings.ranWith(turnKindOf(thread), {
              project,
              plan: turnPlanOf(thread),
            });
            const told = toldOf(thread, note, project, {
              without: withoutMe,
              plan: settings.planNote,
            });
            return runs.turn(project, thread, heard, (counted) =>
              runTurn(
                project,
                input,
                from,
                { more, files, list, note: told, thread, step, ran },
                counted,
              ),
            );
          },
        }
      : {}),
    traced: debug.note,
    preferences,
    created: folders.created,
    moved: async (from, to) => {
      await folders.moved(from, to);
      await debug.moved(from, to);
      await runs.moved(from, to);
    },
    ...(checkAsk
      ? {
          judge: roadmapJudge(checkAsk),
          planJudge: planJudge(checkAsk),
          talkCheck: talkCheck(checkAsk),
          talkMissed: talkMissed(checkAsk),
          checkers: checkers(checkAsk),
        }
      : {}),
  },
  initialChats(seeded.sessions, seeded.shelf),
);
await chats.resume();
const statement = async (project: string, ref: string) => {
  const shown = (await ask("show", { project, ref, reasoning: false, provenance: false }).catch(
    () => null,
  )) as { level1?: { statement?: string } } | null;
  return shown?.level1?.statement ?? ref;
};
// A step is built in the working copy of its part, while that copy exists.
const buildFolder = (project: string, step?: string) => {
  const part = stepsOf(plansOf(chats.events(project))).get(step ?? "")?.part;
  const copy = part === undefined ? undefined : copyPath(project, part);
  return copy !== undefined && existsSync(copy) ? copy : folders.folderOf(project);
};
const pages = buildPages({
  journal,
  events: chats.events,
  folder: buildFolder,
  statement,
  rules: codeRules.inForce,
  ask: judgeAsk(standIn, live),
  checks: checkSettings(settings),
  back: (project, step, text) =>
    builds.answer("build-back", { project, step, text }) ?? Promise.resolve(),
  ok: (project, step) => builds.answer("build-ok", { project, step }) ?? Promise.resolve(),
});
const builds = buildDesk({
  events: chats.events,
  note: chats.note,
  folder: folders.folderOf,
  statement,
  label: (project) => marks.label(project) ?? project,
  live,
  ran: (project, step) => settings.ranWith("building", { project, row: step.id }),
  pages,
  conflict: (project, part) => merger?.conflict(project, part),
});
// The merging agent runs beside real builders, or with a command given in its place.
const mergerStandIn = process.env["LODGE_PROTO_MERGER"];
const merger =
  live || mergerStandIn
    ? mergeAgent({
        events: chats.events,
        note: chats.note,
        folder: folders.folderOf,
        label: (project) => marks.label(project) ?? project,
        tests: async (project) => {
          await journal.load(project);
          return (
            journal.all(project).findLast((entry) => entry.kind === "tests-with")?.command ?? null
          );
        },
        ran: (project) => settings.ranWith("building", { project }),
        standIn: mergerStandIn ? mergerStandIn.split(" ") : null,
        spent: runs.note,
        retry: (project, part) =>
          builds.answer("build-merge", { project, part }) ?? Promise.resolve(),
      })
    : null;
const compares = compareDesk({
  events: chats.events,
  journal,
  folder: folders.folderOf,
  read: runs.read,
});
const questionRules = questionRuleDesk({ events: chats.events, keepAsRule: undefined });
for (const project of chats.projects()) builds.settle(project);
const takeBacks = takeBackDesk({
  events: chats.events,
  note: chats.note,
  folder: folders.folderOf,
  builds,
  chats,
});
const lanes = laneDesk({
  projects: chats.projects,
  events: chats.events,
  chat: (project) => chats.answer("chat-read", { project }) as Promise<never>,
  builds: (project) => builds.answer("build-read", { project }) as Promise<never>,
});
const waits = waitDesk({
  projects: chats.projects,
  events: chats.events,
  waiting: pages.waiting,
  permissions: buildPermissions,
  without: withoutMe,
});
const timeline = timelineDesk({
  events: chats.events,
  history: (project) => chats.answer("chat-log", { project }) as Promise<never>,
  rewindable: async (project) =>
    ((await chats.answer("chat-read", { project })) as { rewindable: string[] }).rewindable,
  folder: folders.folderOf,
});
// The made-up projects have their agent text checked; the imported one was written before the rules.
const writing = writingDesk(seeded.writing.runs, new Set(["kiln", "tidepool"]));
const sections = sectionDesk({
  kept: await sectionKeep.all(),
  save: sectionKeep.save,
  ask: checkAsk ?? undefined,
  areas: async (project) => ((await ask("spec", { project, area: null })) as [0, 0, never])[2],
});
const drawings = drawingDesk(chats.events);
const decisions = decisionDesk(ask, world.person, (project, actor) =>
  world.projects.storeFor(project, actor),
);

// What the person does to a record or in a thread, which a chat notes when it is about its own.
const WITNESSED = new Set(["confirm", "ask", "reply", "close"]);

// The brief a session on a task would get, put together from the task: the server writes one only
// with a runner.
async function briefFor(body: Record<string, unknown>) {
  const view = (await ask("brief", body)) as BriefSource;
  const step = view.workflow ? ` (${view.workflow.position.step} step)` : "";
  return { seen: 0, brief: [`Task: ${view.task.title}${step}.`, view.task.text].join("\n") };
}
interface BriefSource {
  readonly task: { readonly title: string; readonly text: string };
  readonly workflow: { readonly position: { readonly step: string } } | null;
}

// The real server's answer to an operation, unwrapped.
async function ask(operation: string, body: Record<string, unknown>): Promise<unknown> {
  const response = (await world.asPerson(operation, body)) as Response;
  const answer = (await response.json()) as { result?: unknown; error?: { message?: string } };
  if (!response.ok) throw new Error(answer.error?.message ?? `${operation} failed`);
  return answer.result;
}

// A rewind takes the project back, and with it the tasks made since: the sessions that were
// started on those go too. The rewind may have given the project its earlier name back.
async function rewound(named: unknown) {
  const project = chats.nameOf(named as string);
  const listed = JSON.stringify(await ask("task-list", { project }).catch(() => null));
  sessions.forget([project, named as string], (task) => listed.includes(`"${task}"`));
  builds.halt(project);
  builds.settle(project);
}

// A read of a session is a step of its turn; the mark that says whose it is goes no further.
function api(operation: string, sent: Record<string, unknown>): Promise<Response> {
  const project = typeof sent["project"] === "string" ? chats.nameOf(sent["project"]) : null;
  return debug.within(project, () =>
    traceOperation(operation, sent, answer, (project, thread, about, read) =>
      chats.step(threadKey(chats.nameOf(project), thread), operation, about, read),
    ),
  );
}
async function answer(operation: string, sent: Record<string, unknown>): Promise<Response> {
  // A page or a session may still call a renamed project by its earlier name; only the chat's
  // own read is told so.
  const renamed = typeof sent["project"] === "string" && operation !== "chat-read";
  const body = renamed ? { ...sent, project: chats.nameOf(sent["project"] as string) } : sent;
  // A stop reaches both desks: the session ends, and the waiting item about it closes.
  const fromSessions = sessions.answer(operation, body);
  const sampled =
    samples.answer(operation, body) ??
    fromSessions ??
    writing.answer(operation, body) ??
    marks.answer(operation, body) ??
    (await preferences.answer(operation, body)) ??
    (await options.answer(operation, body)) ??
    (await settings.answer(operation, body)) ??
    (await questionRules.answer(operation, body)) ??
    (await debug.answer(operation, body)) ??
    (await folders.answer(operation, body)) ??
    (await builds.answer(operation, body)) ??
    (await takeBacks.answer(operation, body)) ??
    (await pages.answer(operation, body)) ??
    (await runs.answer(operation, body)) ??
    (await compares.answer(operation, body)) ??
    (await codeRules.answer(operation, body)) ??
    drawings.answer(operation, body) ??
    (await lanes.answer(operation, body)) ??
    (await timeline.answer(operation, body)) ??
    (await chats.answer(operation, body)) ??
    (await decisions.answer(operation, body)) ??
    (await sections.answer(operation, body));
  if (sampled !== undefined && operation === "chat-rewind") await rewound(sent["project"]);
  if (sampled !== undefined) return Response.json({ result: sampled });
  if (operation === "launch-read") return Response.json({ result: await briefFor(body) });
  if (operation === "session-read")
    return Response.json({
      result: await runAsSession(ask, body["project"] as string, body["session"] as string),
    });
  const why = chats.notYet(operation, body);
  if (why !== null) throw new Error(why);
  const response = (await world.asPerson(operation, body)) as Response;
  if (response.ok) await chats.touched(body["project"] as string);
  if (response.ok && WITNESSED.has(operation))
    chats.witness(operation, body, ((await response.clone().json()) as { result: unknown }).result);
  if (operation !== "waiting-across" || !response.ok) return response;
  const real = (await response.json()) as { result: { at: string; thread?: string }[] };
  // The server sends a thread's question as text; the seeded options ride along as data.
  const asked = real.result.map((item) => {
    const choice = seeded.writing.choices.get(item.thread ?? "");
    return choice ? { ...item, choice } : item;
  });
  const all = [
    ...(await waits.list([...asked, ...samples.items(), ...chats.waiting()] as { at: string }[])),
  ];
  all.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return Response.json({ result: all });
}

Bun.serve({
  port,
  hostname: "localhost",
  // Bun's development server answers the page only to localhost, so the page is bundled once
  // where the prototype is served at other addresses too.
  development: served.length === 0,
  routes: {
    "/api/v1/:operation": {
      // A desk's refusal reaches the page as the server's own refusals do.
      POST: (request) => postOperation(request, [origin, ...served], request.params.operation, api),
    },
    // elkjs's layout code, which the page runs as a worker.
    "/elk-worker.js": () =>
      new Response(Bun.file(Bun.resolveSync("elkjs/lib/elk-worker.min.js", import.meta.dir))),
    "/*": index,
  },
});
console.log(`lodge prototype on ${[origin, ...served].join(" and ")}`);
