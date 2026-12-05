import type { PlanNote } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";
import { FEATURES } from "../../shared/roadmapCalls.ts";
import { visible } from "../../shared/takeback.ts";
import type { Followed } from "../preferences/types.ts";
import { isQuestion, questionCall } from "../questions/calls.ts";
import { talkCall } from "../talk/calls.ts";
import { restsOn, wordsOf } from "./answered.ts";
import { combining } from "./choices.ts";
import { contractCall, proposeContract, proposeShape } from "./contracts.ts";
import { type Held, heldOf, standingHeld, standingRecords } from "./entries.ts";
import { type ChatLog, inThread } from "./log.ts";
import { needsIn } from "./needs.ts";
import { entriesIn, sameSubject } from "./noting.ts";
import { planCall, proposePlan } from "./planning.ts";
import { planReadCall, planShapeCall } from "./planRead.ts";
import { askedNow, openPoints, waitingPoints } from "./points.ts";
import { partOf } from "./roadmap.ts";
import { roadmapIn, roundCall } from "./rounds.ts";
import { roadmapOf, standing } from "./standing.ts";
import { termCall } from "./termCalls.ts";
import type { sessionTools } from "./tools.ts";
import type { Finding, Proposable } from "./types.ts";

type Tools = ReturnType<typeof sessionTools>;
type Body = Readonly<Record<string, unknown>>;
const PROPOSABLE: readonly string[] = [
  "task-new",
  "roadmap",
  "plan",
  "contract",
  "shape",
] satisfies Proposable[];
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");

// Why a roadmap cannot be proposed yet: a point that is asked now is not settled, so its answer
// could still change the parts, or a point that waits belongs to no part. Null where neither holds.
export function roadmapTooEarly(log: ChatLog, roadmap: string = FEATURES): string | null {
  const open = askedNow(log.events);
  if (open.length > 0) {
    const one = open.length === 1;
    return `${open.map((each) => each.id).join(", ")} ${one ? "is" : "are"} asked now and not settled, and ${one ? "its answer" : "their answers"} could change the parts: propose the roadmap in a turn after ${one ? "it is" : "they are"} settled, and end this turn without it`;
  }
  const { ofPoint } = standing(log);
  const apart = waitingPoints(log.events).filter((each) => !ofPoint.has(each.id));
  const { contracts } = planningOf(log.events);
  const bare = standing(log).parts.filter(
    (part) =>
      part.state === "proposed" &&
      roadmapOf(part) === roadmap &&
      !contracts.get(part.id)?.lines.length,
  );
  if (apart.length === 0 && bare.length > 0)
    return `${bare.map((part) => `${part.id} “${part.name}”`).join(", ")} ${bare.length === 1 ? "has" : "have"} no contract: write what each part can do when it is built with contract, "of" the part's ID, each line with the records it comes from; the author reads a part's contract when the author plans the part, and the check of the roadmap reads them now`;
  if (apart.length === 0) return null;
  const one = apart.length === 1;
  return `${apart.map((each) => each.id).join(", ")} ${one ? "waits" : "wait"} for a part's plan and ${one ? "belongs" : "belong"} to no part: give each to its part with place, in "points"`;
}

// One call of a real session in a project's chat, as it arrives over the wire: checks the
// arguments, runs the tool, and answers with what it made. `findings` is what a check of the
// roadmap found about its parts, kept with the roadmap proposal this call makes. `follows` is the
// working preference the call names as followed. `notes` is what a check of a plan found about its
// steps, kept with the plan proposal this call makes.
export async function sessionCall(
  tools: Tools,
  log: ChatLog,
  body: Body,
  findings: readonly Finding[] = [],
  follows?: Followed,
  notes: readonly PlanNote[] = [],
): Promise<unknown> {
  const tool = body["tool"];
  const text = (name: string) => {
    const value = body[name];
    if (typeof value !== "string" || value.trim() === "")
      throw new Error(`${String(tool)} needs "${name}" as text`);
    return value;
  };
  const texts = (name: string) => {
    const value = body[name] ?? [];
    if (!Array.isArray(value) || value.some((each) => typeof each !== "string"))
      throw new Error(`${String(tool)} takes "${name}" as a list of texts`);
    return value as string[];
  };
  // The ID of an open point of this chat, or a refusal.
  const point = (id: string) => {
    if (!log.events.some((e) => e.id === id && e.kind === "call" && e.tool === "open-point"))
      throw new Error(`no open point ${id} in this chat`);
    return id;
  };
  // The part a call names, where it names one.
  const part = () => (body["part"] == null ? undefined : partOf(log, body["part"]).id);
  // What a part holds of this chat's records, or a refusal: the ID of a record with one entry,
  // or of one entry of a record with several.
  const record = (id: string) => {
    if (standingHeld(log.events).some((held) => held.key === id)) return id;
    const whole = standingRecords(log.events).find((each) => each.record === id);
    if (whole)
      throw new Error(
        `record ${id} has several entries, and a part holds each on its own: name ${heldOf(whole)
          .map((held) => held.key)
          .join(", ")}`,
      );
    throw new Error(`no record or entry ${id} stands in this chat`);
  };
  switch (tool) {
    case "part": {
      const records = texts("records").map(record);
      const points = texts("points").map(point);
      const shared = texts("shared").map(record);
      // A part the session names rests on something the chat holds.
      if (records.length + points.length + shared.length === 0)
        throw new Error(
          'a part rests on at least one record or open point of this chat: name them in "records" or "points", or in "shared" a record that stays in its own part as well. For something the part\'s plan has to settle that the chat does not hold yet, call open-point with "later": true and without "part" first, then name the ID it answers with in "points" here',
        );
      const { ofRecord, ofPoint } = standing(log);
      const apart = shared.filter((id) => !ofRecord.has(id));
      if (apart.length > 0)
        throw new Error(
          `${apart.join(", ")} ${apart.length === 1 ? "is" : "are"} in no part yet: "shared" is for a record another part holds, so name ${apart.length === 1 ? "it" : "them"} in "records"`,
        );
      // What another part held moves here, since one part holds a record or an open point.
      const moved = [
        ...records.filter((id) => ofRecord.has(id)),
        ...points.filter((id) => ofPoint.has(id)),
      ];
      const { name, mock } = { name: text("name"), mock: body["mock"] === true };
      const needs = needsIn(log, body["needs"], null, "part");
      const made = tools.part({
        name,
        text: text("text"),
        mock,
        records,
        points,
        shared,
        needs,
        roadmap: roadmapIn(log, body, "roadmap"),
      }).id;
      return moved.length > 0 ? { part: made, moved } : { part: made };
    }
    case "part-edit": {
      const edited = partOf(log, body["part"]).id;
      const how = {
        ...(body["name"] !== undefined ? { name: text("name") } : {}),
        ...(body["text"] !== undefined ? { text: text("text") } : {}),
        ...(typeof body["mock"] === "boolean" ? { mock: body["mock"] } : {}),
        ...(body["needs"] !== undefined
          ? { needs: needsIn(log, body["needs"], edited, "part") }
          : {}),
      };
      if (Object.keys(how).length === 0)
        throw new Error('part-edit changes "name", "text", "mock", or "needs": give at least one');
      return { id: tools.editPart(edited, how).id };
    }
    case "part-move": {
      const before = body["before"] == null ? null : partOf(log, body["before"]).id;
      return { id: tools.movePart(partOf(log, body["part"]).id, before).id };
    }
    case "place": {
      const items = [...texts("records").map(record), ...texts("points").map(point)];
      if (items.length === 0) throw new Error('place needs "records" or "points"');
      return { id: tools.place(items, part() ?? null).id };
    }
    case "share": {
      const shared = record(text("record"));
      const { ofRecord } = standing(log);
      const to = partOf(log, body["part"]).id;
      if (!ofRecord.has(shared))
        throw new Error(`${shared} is in no part yet: give it to its part with place first`);
      if (ofRecord.get(shared) === to) throw new Error(`${shared} is in that part already`);
      return { id: tools.share(shared, to).id };
    }
    case "withdraw-parts": {
      // The parts a waiting roadmap proposal asks the go for stay; those of another roadmap go.
      const { parts, askedBy } = standing(log);
      const waiting = new Set([...askedBy.values()].flat());
      const own = parts
        .filter((each) => each.state === "proposed" && !waiting.has(each.id))
        .map((each) => each.id);
      if (own.length === 0 && waiting.size > 0)
        throw new Error("the roadmap proposal waits for the author's answer; its parts stay");
      if (own.length === 0) throw new Error("no part of yours waits to be proposed");
      tools.withdrawParts(own);
      return { withdrawn: own };
    }
    case "todo":
      return { id: tools.todo(text("text"), part()).id };
    // A reply with no text ends the turn and puts no message.
    case "say":
      return typeof body["text"] === "string" && body["text"].trim() === ""
        ? {}
        : { id: tools.say(text("text"), follows).id };
    case "to-ask":
      return { id: tools.toAsk(texts("matters"), texts("raised")).id };
    case "heading":
      return { id: tools.heading(text("title")).id };
    case "open-point": {
      const choices = texts("choices");
      const recommended = body["recommended"];
      if (recommended !== undefined && !choices.includes(recommended as string))
        throw new Error('"recommended" must be one of "choices", word for word');
      if (recommended !== undefined && typeof body["why"] !== "string")
        throw new Error('a recommendation needs "why": one short reason the author can weigh');
      const means = texts("means");
      if (means.length > 0 && means.length !== choices.length)
        throw new Error('"means" gives one line for each of "choices", in their order');
      if (means.length > 0 && recommended !== undefined)
        throw new Error(
          'a point that says what each choice means is the author\'s to decide: leave out "recommended" and "why"',
        );
      const both = combining(choices);
      if (both !== undefined)
        throw new Error(
          `the choice "${both}" takes other choices together: leave it out and give "several": true, so that the author takes each one that applies`,
        );
      const later = body["later"] === true;
      const about = body["about"] == null ? undefined : text("about");
      if (
        about !== undefined &&
        !standingRecords(log.events).some((each) => each.record === about) &&
        !standing(log).parts.some((each) => each.id === about) &&
        !isQuestion(log, about)
      )
        throw new Error(
          `no record, part, or detail question ${about} stands in this chat: "about" names one of them`,
        );
      const made = tools.openPoint(text("text"), {
        about,
        choices,
        recommended: recommended as string | undefined,
        why: recommended === undefined ? undefined : text("why"),
        means,
        several: body["several"] === true,
        part: part(),
        later,
        follows,
      }).id;
      // Once the project has parts, a point that waits is given to the part whose plan it waits for.
      return later && part() === undefined && standing(log).parts.length > 0
        ? {
            point: made,
            note: 'this point belongs to no part yet: name it in "points" of the part you name next, or give it to a part with place',
          }
        : { point: made };
    }
    case "discuss": {
      const asked = point(text("point"));
      if (!openPoints(log.events).some((each) => each.id === asked))
        throw new Error(`${asked} is settled: talk about it in your reply, without discuss`);
      return { id: tools.discuss(asked).id };
    }
    case "suggest-name": {
      const why = body["text"];
      return {
        id: tools.suggestName(text("name").trim(), typeof why === "string" ? why.trim() : "").id,
      };
    }
    case "suggest-preference":
      return { id: tools.suggestPreference(text("text").trim()).id };
    case "withdraw-proposal": {
      const id = text("proposal");
      const events = visible(log.events);
      const last = events.findLast(
        (event) =>
          event.kind === "call" &&
          (event.tool === "answer" || event.tool === "retract" || event.tool === "reopen") &&
          event.proposal === id,
      );
      const waits =
        events.some(
          (event) =>
            event.kind === "call" &&
            event.tool === "propose" &&
            event.id === id &&
            inThread(event, log.thread) &&
            ["contract", "plan", "shape"].includes(event.operation),
        ) &&
        (last === undefined || (last.kind === "call" && last.tool === "reopen"));
      if (!waits) throw new Error(`no proposed plan ${id} waits for the author's answer`);
      return { id: tools.retract(id).id };
    }
    case "settle-point":
      return { id: tools.settlePoint(point(text("point")), text("reason")).id };
    case "propose": {
      const operation = text("operation");
      if (operation === "project-rename")
        throw new Error("a name for the project is suggested with suggest-name, and not proposed");
      if (!PROPOSABLE.includes(operation))
        throw new Error(`propose takes the operations ${PROPOSABLE.join(", ")}`);
      if (operation === "plan") return { id: proposePlan(log, body, notes).id };
      if (operation === "contract") return { id: proposeContract(log, body).id };
      if (operation === "shape") return { id: proposeShape(log, body, notes).id };
      // A project's first plan is the plan of a part, which the author starts on the roadmap.
      if (
        operation === "task-new" &&
        !log.events.some((e) => e.kind === "call" && e.tool === "part")
      )
        throw new Error(
          "this project has no roadmap yet: name its parts with part, and propose the roadmap",
        );
      const roadmap = operation === "roadmap" ? roadmapIn(log, body, "value") : "";
      if (
        operation === "roadmap" &&
        !standing(log).parts.some((e) => e.state === "proposed" && roadmapOf(e) === roadmap)
      )
        throw new Error("no part waits to be proposed: name the parts with part first");
      const early = operation === "roadmap" ? roadmapTooEarly(log, roadmap) : null;
      if (early !== null) throw new Error(early);
      const made = tools.propose(
        operation as Proposable,
        operation === "roadmap" ? "" : text("title"),
        text("text"),
        operation === "roadmap" ? roadmap : text("value"),
        operation === "roadmap" ? findings : [],
      );
      return { id: made.id };
    }
    case "add":
    case "replace": {
      const earlier =
        tool === "replace"
          ? log.events.find(
              (event) =>
                event.kind === "call" && event.tool === "add" && event.record === body["record"],
            )
          : undefined;
      if (tool === "replace" && (earlier?.kind !== "call" || earlier.tool !== "add"))
        throw new Error(`no record ${String(body["record"])} of this chat`);
      const replaced = earlier?.kind === "call" && earlier.tool === "add" ? earlier : null;
      // What an add takes over from an earlier record, which stays in force.
      const taken =
        tool === "add" && body["extends"] != null
          ? standingHeld(log.events).find((held) => held.key === record(text("extends")))
          : undefined;
      const from =
        taken && standingRecords(log.events).find((each) => each.record === taken.record);
      const twin =
        tool === "add" && body["extends"] === undefined && body["entries"] === undefined
          ? sameSubject(text("title"), standingHeld(log.events))
          : undefined;
      if (twin)
        throw new Error(
          `an entry “${twin.title}” (${twin.key}) stands already, and this title names the same subject. Where this record says more about that thing, send it with "extends": "${twin.key}" and with "title" and "text" as the whole entry reads from now on. A further property or ability of the same thing is more about it. Only where it is about a different thing, send it again with "extends": null.`,
        );
      if (taken && body["entries"] !== undefined)
        throw new Error('a record that "extends" an entry has one entry: leave "entries" out');
      const area = replaced?.area ?? from?.area ?? text("area");
      const intro = typeof body["area_intro"] === "string" ? body["area_intro"] : `About: ${area}.`;
      const quote = body["quote"];
      const rests =
        typeof quote === "string" && quote !== ""
          ? restsOn(log.events, texts("settles"), quote)
          : undefined;
      const entries = entriesIn(body["entries"], (id) => partOf(log, id).id, replaced);
      if (entries && entries.length > 1 && part() !== undefined)
        throw new Error('a record with several entries takes no "part": give each entry its own');
      const [only] = entries ?? [];
      const made = await tools.add({
        area: [slug(area), area, intro],
        title: text("title"),
        text: text("text"),
        why: text("why"),
        ...(rests?.typed ? { quote: rests.typed } : {}),
        ...(rests ? { said: true, words: rests.words } : {}),
        ...(rests?.account ? { account: rests.account } : {}),
        ...(entries ? { entries } : {}),
        ...(replaced
          ? { replaces: { record: replaced.record, entries: heldOf(replaced).map((h) => h.entry) } }
          : {}),
        ...(taken ? { extends: { key: taken.key, entry: taken.entry } } : {}),
        settles: texts("settles").map(point),
        ...(part() !== undefined ? { part: part() as string } : {}),
        ...(entries?.length === 1 && only?.part !== undefined ? { part: only.part } : {}),
        follows,
      });
      return made.entries.length > 0 ? made : { record: made.record };
    }
    // One entry takes in further ones, which are retired. Nothing new is said, so the record
    // rests on her answers where every record behind the entries does.
    case "merge": {
      const standingNow = standingHeld(log.events);
      const held = (key: string) => standingNow.find((each) => each.key === record(key)) as Held;
      const into = held(text("into"));
      const folded = [...new Set(texts("entries"))].map(held);
      if (folded.length === 0 || folded.some((each) => each.key === into.key))
        throw new Error(
          'merge folds other entries into "into": name at least one in "entries", and not "into" itself',
        );
      const behind = [...new Set([into, ...folded].map((each) => each.record))];
      const typed = (await Promise.all(behind.map(tools.quoteOf))).flatMap((each) => each ?? []);
      const records = standingRecords(log.events);
      const from = records.find((each) => each.record === into.record);
      const area = from?.area ?? "";
      const said = behind.every(
        (id) => records.find((each) => each.record === id)?.basis === "said",
      );
      const made = await tools.add({
        area: [slug(area), area, `About: ${area}.`],
        title: text("title"),
        text: text("text"),
        why: text("why"),
        ...(typed.length > 0 ? { quote: typed.join("\n") } : {}),
        ...(said ? { said: true, words: wordsOf(typed) } : {}),
        extends: into,
        merges: folded,
        follows,
      });
      return { record: made.record, ...(said ? { quote: wordsOf(typed) } : {}) };
    }
    case "reply": {
      const thread = text("thread");
      const asked = log.events.find(
        (event) => event.kind === "call" && event.tool === "ask" && event.thread === thread,
      );
      if (asked?.kind !== "call" || asked.tool !== "ask")
        throw new Error(`no thread ${thread} on a record of this chat`);
      await tools.reply(asked.ref, thread, text("text"));
      return {};
    }
    default: {
      const planned =
        planCall(log, body) ??
        contractCall(log, body) ??
        planReadCall(log, body) ??
        planShapeCall(log, body) ??
        questionCall(log, body) ??
        talkCall(log, body) ??
        termCall(log, body) ??
        roundCall(log, body);
      if (planned !== undefined) return planned;
      throw new Error(`no tool "${String(tool)}"`);
    }
  }
}
