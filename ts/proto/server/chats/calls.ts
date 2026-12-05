import { planOn, plansOf } from "../../shared/plans.ts";
import { FEATURES } from "../../shared/roadmapCalls.ts";
import type { Followed } from "../preferences/types.ts";
import type { Seeder } from "../seed/agent.ts";
import { checkTalkDone } from "../talk/calls.ts";
import { restsOn } from "./answered.ts";
import { type BuildHands, buildCall } from "./buildCalls.ts";
import type { TurnChecks } from "./checks.ts";
import { shapeTooEarly } from "./contracts.ts";
import { standingEntries, statementOf } from "./entries.ts";
import { unasked } from "./held.ts";
import { unaskedParts } from "./heldParts.ts";
import type { Judge } from "./judge.ts";
import type { ChatLog } from "./log.ts";
import { type EntryNote, withEarlier, withEntries } from "./noting.ts";
import { wrongChat } from "./place.ts";
import { plainNotes } from "./plainCheck.ts";
import type { PlanJudge } from "./planJudge.ts";
import { planTooEarly } from "./planning.ts";
import { planSentBack, reviewPlan } from "./planReview.ts";
import { named } from "./progress.ts";
import { reviewRoadmap, sentBack } from "./review.ts";
import { afterProposal, sessionGives } from "./runNotes.ts";
import { roadmapTooEarly, sessionCall } from "./session.ts";
import { standing } from "./standing.ts";
import { sessionTools } from "./tools.ts";
import type { chatTurns } from "./turns.ts";
import type { Verdict } from "./types.ts";

const SECOND_LOOK =
  "Not taken yet. The page shows every record, part, point, and proposal of this turn as a line, with its text. Strike from your reply every sentence that says what those lines say, including why the parts are in their order where the proposal says it. Then send say again: with what is left, or with an empty text where nothing is left.";
const NOT_TAKEN = "Not taken yet.";
const BESIDE_REFUSED =
  "Not taken: a call you made in the same message as this reply was refused, so the turn is not done. Read that call's answer and act on it, then send say in a message of its own.";

// The titles of the records that stand from the person's own words.
function saidTitles(log: ChatLog): readonly string[] {
  const adds = log.events.flatMap((event) =>
    event.kind === "call" && event.tool === "add" ? [event] : [],
  );
  const replaced = new Set(adds.map((add) => add.replaces));
  return adds
    .filter((add) => add.by === "session" && add.basis === "said" && !replaced.has(add.record))
    .map((add) => add.title);
}

type Body = Record<string, unknown>;
// The calls that name the working preference they followed.
const NAMING: readonly string[] = ["say", "add", "replace", "open-point"];
interface Deps {
  readonly seeders: ReadonlyMap<string, Seeder>;
  readonly label: (project: string) => string | undefined;
  readonly turns: ReturnType<typeof chatTurns>;
  readonly checks: TurnChecks;
  // Checks a roadmap before a real session's proposal of it reaches the person.
  readonly judge?: Judge | undefined;
  // Checks a part's plan before a real session's proposal of it reaches the person.
  readonly planJudge?: PlanJudge | undefined;
  // Reads a plan's talk as its session says it is done; a text sends the session back to it.
  readonly talkEnd?: (log: ChatLog, seeder: Seeder, body: Body) => Promise<string | null>;
  // The working preferences a session of a project works under.
  readonly preferences?: ((project: string) => readonly Followed[]) | undefined;
  // Gives the session's own go for a contract, a plan, or a shape of the code it proposed.
  readonly accept: (log: ChatLog, proposal: string) => Promise<unknown>;
  // Passes a matter between a plan's chat and the project's; undefined for any other call.
  readonly pass: (log: ChatLog, body: Body) => unknown;
  // What the coordinator of a plan's build does in the project's build.
  readonly build?: BuildHands | undefined;
}
const textOf = (body: Body, name: string) => (typeof body[name] === "string" ? body[name] : "");

// The calls of a real session in a project's chat, with the checks around them: a roadmap is
// checked before it is proposed, records and open points beside the turn, and the reply last.
export function sessionCalls(deps: Deps) {
  const { seeders, label, turns, checks, judge, planJudge, preferences, accept } = deps;
  const inForce = (log: ChatLog) => preferences?.(log.project) ?? [];
  // The preference a call names as followed; a refusal where it names none in force.
  const followed = (log: ChatLog, body: Body): Followed | undefined => {
    const id = body["preference"];
    const known = inForce(log).map((each) => each.id);
    const names = NAMING.includes(body["tool"] as string) && body["text"] !== "";
    // While preferences are in force the session says for each such call whether one shaped it,
    // since it leaves the answer out otherwise.
    if (id === undefined && names && known.length > 0)
      throw new Error(
        `give "preference": the ID of the working preference that made this call different from what you would have done without it (${known.join(", ")}), or null where none did`,
      );
    if (id == null) return undefined;
    const found = inForce(log).find((each) => each.id === id);
    if (found) return found;
    throw new Error(
      `no working preference ${String(id)} is in force: give "preference": null${known.length > 0 ? `, or one of ${known.join(", ")}` : ""}`,
    );
  };
  const roadmap = async (log: ChatLog, seeder: Seeder, check: Judge): Promise<Verdict> => {
    turns.note(log.key, "Checking the roadmap");
    return reviewRoadmap(check, seeder, log, label(log.project) ?? log.project).finally(() =>
      turns.note(log.key, "Working"),
    );
  };
  // A turn's reply waits for its checks. It is sent back once: for what the page shows already,
  // for what the checks found, or for both.
  const say = async (log: ChatLog, seeder: Seeder, body: Body) => {
    const text = textOf(body, "text");
    if (turns.besideRefused(log.key, body["use"])) return { error: BESIDE_REFUSED };
    const look = text.trim() !== "" && turns.sendsBack(log) ? SECOND_LOOK : null;
    turns.note(log.key, "Checking the records and the reply");
    const found = turns.first(log.key, "checks") ? await checks.look(log, seeder, text) : null;
    turns.note(log.key, "Working");
    if (look !== null || found !== null)
      return { error: [look ?? NOT_TAKEN, found].filter(Boolean).join("\n\n") };
    // A record that waits for the person is asked about in the chat before the turn ends.
    // So is a part of the proposed roadmap that a check still finds something about.
    const silent = [unasked(log.events, await checks.held(log, seeder)), unaskedParts(log.events)]
      .filter((each) => each !== null)
      .join("\n\n");
    if (silent !== "" && turns.first(log.key, "waiting"))
      return { error: `${NOT_TAKEN}\n\n${silent}` };
    const keep = await checks.close(log, seeder, text);
    // The checks take a while, and the turn may have been stopped or rewound in them.
    if (turns.refusal(log.key) !== null) return { error: turns.refusal(log.key) };
    const result = await sessionCall(sessionTools(seeder, log), log, body, [], followed(log, body));
    keep();
    turns.replied(log.key);
    return result;
  };
  // The findings a roadmap proposal carries on its parts; an error where it is sent back first,
  // which a turn's proposal is twice at most.
  const proposing = async (log: ChatLog, seeder: Seeder, check: Judge) => {
    const verdict = await roadmap(log, seeder, check);
    if (turns.refusal(log.key) !== null) return { error: turns.refusal(log.key) };
    log.put({ kind: "call", by: "session", tool: "check", of: "roadmap", about: "", ...verdict });
    if (verdict.outcome === "found") {
      if (turns.first(log.key, "roadmap")) return { error: sentBack(log, verdict.findings) };
      if (turns.first(log.key, "roadmap again"))
        return { error: sentBack(log, verdict.findings, true) };
    }
    return {
      findings: verdict.findings.flatMap(({ part, text }) => (part ? [{ part, text }] : [])),
    };
  };
  // What a check found about the steps of the plan a call proposes; an error where the proposal
  // is sent back first, which a turn's proposal is once. Nothing where the proposal is refused
  // anyway, or no check is set up.
  const planning = async (log: ChatLog, seeder: Seeder, body: Body) => {
    const plans = plansOf(log.events);
    const plan = planOn(plans, String(body["value"]));
    const leaves = Array.isArray(body["leaves"]) ? (body["leaves"] as string[]) : [];
    if (!plan || planTooEarly(log, plan, leaves) !== null) return { notes: [] };
    const plain = plainNotes(plan, plans, "rows");
    if (planJudge) turns.note(log.key, "Checking the plan");
    const judged = planJudge
      ? await reviewPlan(planJudge, seeder, log, label(log.project) ?? log.project, plan).finally(
          () => turns.note(log.key, "Working"),
        )
      : null;
    if (turns.refusal(log.key) !== null) return { error: turns.refusal(log.key) };
    const notes = [...plain, ...(judged ?? [])];
    if (notes.length > 0 && turns.first(log.key, `plan ${plan.of}`))
      return { error: planSentBack(plan, notes) };
    return { notes };
  };
  // What the plain check finds about the shape of the code a call proposes; an error where the
  // proposal is sent back first, which a turn's proposal is once.
  const shaping = (log: ChatLog, body: Body) => {
    const plans = plansOf(log.events);
    const plan = planOn(plans, String(body["value"]));
    if (!plan || shapeTooEarly(plan) !== null) return { notes: [] };
    const notes = plainNotes(plan, plans, "shape");
    if (notes.length > 0 && turns.first(log.key, `shape ${plan.of}`))
      return { error: planSentBack(plan, notes, "shape") };
    return { notes };
  };
  // One call other than the reply, with the checks its record or open point starts.
  const make = async (log: ChatLog, seeder: Seeder, body: Body): Promise<unknown> => {
    const { tool } = body;
    const passed = deps.pass(log, body);
    if (passed !== undefined) return passed;
    const coordinated = deps.build && buildCall(log, body, deps.build);
    if (coordinated !== undefined) return coordinated;
    const waits = standing(log).parts.some((part) => part.state === "proposed");
    const roadmapAsked = tool === "propose" && body["operation"] === "roadmap";
    // A roadmap that is refused anyway is not checked first.
    const named = typeof body["value"] === "string" ? body["value"] : FEATURES;
    const early = roadmapAsked ? roadmapTooEarly(log, named) : null;
    if (early !== null) return { error: early };
    const checked =
      judge && waits && roadmapAsked ? await proposing(log, seeder, judge) : { findings: [] };
    if ("error" in checked) return checked;
    if (tool === "talk-done") checkTalkDone(log, body);
    const unasked = tool === "talk-done" ? await deps.talkEnd?.(log, seeder, body) : null;
    if (typeof unasked === "string") return { error: unasked };
    const planned =
      tool === "propose" && body["operation"] === "plan"
        ? await planning(log, seeder, body)
        : tool === "propose" && body["operation"] === "shape"
          ? shaping(log, body)
          : { notes: [] };
    if ("error" in planned) return planned;
    const tools = sessionTools(seeder, log, checks.on);
    const follows = followed(log, body);
    const before = standingEntries(log.events);
    const { quote: rests, ...result } = (await sessionCall(
      tools,
      log,
      body,
      checked.findings,
      follows,
      planned.notes,
    )) as { record?: string; point?: string; quote?: string; id?: string };
    // A contract, a plan, or a shape of the code gets the session's own go where the author does
    // not wait at it, and the session is told which it was.
    const proposal = log.events.find(
      (event) => event.kind === "call" && event.tool === "propose" && event.id === result.id,
    );
    if (tool === "propose" && proposal?.kind === "call" && proposal.tool === "propose") {
      if (proposal.operation === "roadmap" || proposal.operation === "task-new") return result;
      const given = sessionGives(log, proposal);
      if (given) await accept(log, proposal.id);
      return { ...result, next: afterProposal(log, proposal, given) };
    }
    const whole = { title: textOf(body, "title"), text: textOf(body, "text") };
    if (tool === "merge" && result.record !== undefined) {
      const folded = new Set([body["into"], ...(body["entries"] as string[])]);
      const earlier = before.filter((each) => folded.has(each.key));
      checks.merged(log, result.record, { merged: whole, earlier }, rests);
      return result;
    }
    if (result.record !== undefined)
      checks.entries(log, result.record, whole.title, {
        written: (body["entries"] as EntryNote[] | undefined) ?? [whole],
        // What the record rewrites is not beside it.
        standing: before.filter(
          (each) => each.key !== body["extends"] && each.record !== body["record"],
        ),
      });
    const quote = textOf(body, "quote");
    if (result.record !== undefined && quote !== "") {
      const settles = new Set(body["settles"] as string[] | undefined);
      checks.record(
        log,
        seeder,
        result.record,
        {
          quote,
          title: textOf(body, "title"),
          text: withEarlier(
            withEntries(textOf(body, "text"), body["entries"] as EntryNote[] | undefined),
            tool === "add" && body["extends"] != null,
            statementOf(log.events, body["extends"]),
          ),
          why: textOf(body, "why"),
          asked: log.events.flatMap((event) =>
            event.kind === "call" && event.tool === "open-point" && settles.has(event.id)
              ? [
                  {
                    text: event.text,
                    choices: event.choices ?? [],
                    recommended: event.recommended,
                    why: event.why,
                  },
                ]
              : [],
          ),
        },
        restsOn(log.events, [...settles], quote).words,
      );
    }
    if (result.record !== undefined && quote === "")
      checks.assumed(log, result.record, {
        title: textOf(body, "title"),
        text: withEntries(textOf(body, "text"), body["entries"] as EntryNote[] | undefined),
        why: textOf(body, "why"),
        settled: saidTitles(log),
        preferences: inForce(log).map((each) => each.text),
      });
    if (tool === "open-point" && result.point !== undefined)
      checks.point(log, result.point, {
        text: textOf(body, "text"),
        choices: (body["choices"] as string[] | undefined) ?? [],
        recommended: body["recommended"] as string | undefined,
        why: body["why"] as string | undefined,
        means: (body["means"] as string[] | undefined) ?? [],
        several: body["several"] === true,
        later: body["later"] === true,
        parts: standing(log).parts.map((part) => part.name),
        preferences: inForce(log).map((each) => each.text),
      });
    return result;
  };
  return {
    // One call. A refusal is its answer, not a failure of the request, so that the session can
    // read it.
    async call(log: ChatLog, body: Body): Promise<unknown> {
      const seeder = seeders.get(log.project);
      const reply = body["tool"] === "say";
      const refusal = seeder
        ? (turns.credentialRefusal(log, body["credential"], body["tool"]) ??
          turns.refusal(log.key) ??
          wrongChat(log, body))
        : "this project is read only here";
      if (!seeder || refusal !== null) return { error: refusal };
      const answer = await turns.step(log.key, String(body["tool"]), named(body), () =>
        (reply ? say(log, seeder, body) : make(log, seeder, body)).catch((error: unknown) => ({
          error: error instanceof Error ? error.message : String(error),
        })),
      );
      const refused = typeof answer === "object" && answer !== null && "error" in answer;
      if (refused && !reply) turns.refuses(log.key, body["use"]);
      return answer;
    },
    // Ends the checks of a turn that ended without its reply.
    async ended(log: ChatLog) {
      const seeder = seeders.get(log.project);
      if (seeder) (await checks.close(log, seeder, null))();
    },
    // Runs a check once more at the person's asking: of a record, or of the roadmap proposal
    // that waits for her.
    async again(log: ChatLog, of: unknown, about: string) {
      const seeder = seeders.get(log.project);
      if (!seeder)
        throw new Error(
          "This prototype cannot check this project. Create a new project to have checks.",
        );
      if (of === "record") return checks.again(log, seeder, about);
      const waits = log.events.some(
        (event) => event.kind === "call" && event.tool === "propose" && event.id === about,
      );
      if (of !== "roadmap" || !waits || standing(log).asked.length === 0)
        throw new Error("Nothing waits to be checked here. Reload the page.");
      if (!judge)
        throw new Error(
          "Nothing was checked: no check is set up. Start the prototype with a real session to turn checks on.",
        );
      const verdict = await reviewRoadmap(judge, seeder, log, label(log.project) ?? log.project);
      log.put({ kind: "call", by: "person", tool: "check", of: "roadmap", about, ...verdict });
    },
  };
}
