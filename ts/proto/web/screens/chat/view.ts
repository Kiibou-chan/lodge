import { passedOn } from "../../../shared/passedOn.ts";
import type { MustWait } from "../../../shared/planCalls.ts";
import { type PlanStep, stepsOfEvents } from "../../../shared/planSteps.ts";
import { type Plan, type Planning, planningOf } from "../../../shared/plans.ts";
import { supersededProposals } from "../../../shared/superseded.ts";
import { visible } from "../../../shared/takeback.ts";
import type { Chat, ChatEvent, Followed, LookUp, Proposable, Verdict } from "../../api/chat.ts";
import { CHANGES, type CheckRun, checksOf } from "./checks.ts";
import { extendedIn, heldOf } from "./entries.ts";
import { noticeOf } from "./notices.ts";
import { type Roadmap, roadmapOf } from "./parts.ts";
import { draftOf } from "./pointDrafts.ts";
import { withoutRepeatedRan } from "./ranLines.ts";
import { type TalkLine, talkLineShows, talkLines } from "./talkLines.ts";

interface Placed {
  readonly id: string;
  readonly at: string;
}
type Topic = Placed & { readonly kind: "topic"; readonly title: string };
type Said = Placed & {
  readonly kind: "message";
  readonly by: "session" | "person";
  readonly text: string;
  // Whether the chat can go back to just before this message.
  readonly rewindable: boolean;
  // The working preference the session says it followed in it.
  readonly follows: Followed | null;
};
// The person's answers to open points, sent together.
type Answered = Placed & {
  readonly kind: "answers";
  // Each answer as the choices she took and the words she added.
  readonly answers: readonly {
    readonly question: string;
    readonly picks: readonly string[];
    readonly own: string;
  }[];
  readonly rewindable: boolean;
};
// One thing the chat has to settle, as the session noted it.
export interface Point {
  readonly id: string;
  readonly text: string;
  readonly choices: readonly string[];
  readonly recommended: string | null;
  // Why the session would take it.
  readonly why: string | null;
  // What taking each choice means for the project, in the order of the choices; empty where the
  // session did not say.
  readonly means: readonly string[];
  // What a check found about the point as it is put.
  readonly notes: readonly string[];
  // The working preference the session says it followed in putting it.
  readonly follows: Followed | null;
  readonly several: boolean;
  // Whether the session talks it through with her: what she said about it so far is no decision.
  readonly discussed: boolean;
  // open: waits for the person; answered: she answered and no record holds it yet.
  readonly state: "open" | "answered" | "settled";
  readonly answer: string | null;
  // The part of the project it belongs to.
  readonly part: string | null;
  // The plan whose own chat it is asked in; null in the project's chat. The server reads the same
  // from the same list (server/chats/points.ts).
  readonly thread: string | null;
  // Whether it waits for its part's plan, out of the form: the session left it for later, she
  // has not taken it up, and the part has no plan. The server reads the same from the same list
  // (server/chats/points.ts).
  readonly waits: boolean;
}
// A quiet line on something that happened beside the conversation.
// `ran` marks the line that says with which model a turn ran.
type Noticed = Placed & { readonly kind: "notice"; readonly text: string; readonly ran: boolean };
// The planning of a part, where the person started it.
type Started = Placed & { readonly kind: "run"; readonly part: string };
// What the session looked up outside the chat, one after another, as one line that opens.
export type LookedUp = Placed & {
  readonly kind: "looked-up";
  readonly sources: { readonly how: LookUp; readonly text: string }[];
};
// One entry of a record, as a part holds it: under the record's ID where the record has one
// entry, under its own where it has several, and then with its text.
interface Entry {
  readonly key: string;
  readonly title: string;
  readonly text: string | null;
  // The part of the project that holds it, and the further parts it belongs to as well.
  readonly part: string | null;
  readonly also: readonly string[];
}
// An entry of a standing record as a list shows it: with the record it came from, and with the
// record's title where the record has several entries.
export interface Held extends Entry {
  readonly card: Recorded;
  readonly of: string | null;
}
export const heldRows = (cards: readonly Recorded[]): readonly Held[] =>
  cards.flatMap((card) =>
    card.entries.map((entry) => ({
      ...entry,
      card,
      of: card.entries.length > 1 ? card.title : null,
    })),
  );
// A record the session added, where it came up.
export type Recorded = Placed & {
  readonly kind: "record";
  readonly record: string;
  readonly title: string;
  // Its entries: one, or several where it is about things that stand side by side.
  readonly entries: readonly Entry[];
  // The title of the area its entries stand in.
  readonly area: string;
  readonly basis: "said" | "inferred";
  readonly seen: boolean;
  // Whether a later record of the chat replaced this one.
  readonly replaced: boolean;
  // Whether she took it back to decide it herself, so that the session asks it instead.
  readonly asked: boolean;
  // How the check against her words ended, where it did not come out clean and she has not
  // confirmed the record since.
  readonly check: Verdict | null;
  // The working preference the session says it followed in writing it.
  readonly follows: Followed | null;
  // What a check found a person who uses the project would notice in it, for a record the
  // session concluded itself.
  readonly noticed: readonly string[];
  // Whether the record would settle an open point once it stands.
  readonly settles: boolean;
  // The answers of hers it rests on: each with what was asked, the offered choices she took,
  // and what she wrote herself.
  readonly rests: readonly { question: string; picks: readonly string[]; own: string }[];
  // Whether it folds earlier entries into one, and so rests on what those rested on.
  readonly merged: boolean;
  // Whether the turn that wrote it still runs, so that the session may yet change it.
  readonly running: boolean;
};
// An operation with an effect, which the session proposes and the person answers.
export type Proposed = Placed & {
  readonly kind: "action";
  readonly operation: Proposable;
  readonly title: string;
  readonly text: string;
  // withdrawn: the session took it back before she answered. declined: she said no, or it is a
  // rename proposal nobody answered, which can no longer be answered.
  readonly state: "asks" | "done" | "declined" | "withdrawn";
  readonly made: string | null;
  // The new name, for a rename.
  readonly value: string;
  // How many open points wait for the plans of a roadmap's parts.
  readonly waiting: number;
  // How many changes its parts took since the roadmap was last checked.
  readonly changed: number;
  // On a roadmap: how many parts it asks for, how many changes they took since it was proposed,
  // and whether its one check found nothing, which the line then says itself.
  readonly parts: number;
  readonly since: number;
  readonly clean: boolean;
  // Whether the turn that proposed it still runs.
  readonly running: boolean;
  // Who answered it, and why it waits for her where she did not choose to look.
  readonly by: "person" | "session" | null;
  readonly must: MustWait | null;
  // Whether a roadmap waits for open points that are asked now: an answer could change its parts.
  // The server reads the same from the same list (server/chats/points.ts).
  readonly blocked: boolean;
};
// The runs of the roadmap's check before and after a proposal, as one line.
export type RoadmapChecked = Placed & {
  readonly kind: "checked";
  readonly proposal: string;
  readonly runs: readonly CheckRun[];
  // Whether the proposal still waits, so that the check can be run again.
  readonly waits: boolean;
};
// Questions of the person that a turn of the session left without an answer.
export type Unanswered = Placed & {
  readonly kind: "unanswered";
  readonly questions: readonly string[];
};
// A matter passed between a plan's chat and the project's chat, as each of the two shows it:
// passed on or its answer arrived in the plan's chat, arrived or answered in the project's.
export type PassedItem = Placed & {
  readonly kind: "passed";
  readonly what: "on" | "answered" | "arrived" | "back";
  // The part or subpart whose plan passed it on.
  readonly of: string;
  readonly text: string;
  readonly needs: string | null;
  // Whether the matter has its answer.
  readonly done: boolean;
  // Where the other chat shows it.
  readonly there: string | null;
};
type ChatItem =
  | Topic
  | Said
  | Answered
  | Noticed
  | Started
  | LookedUp
  | Recorded
  | Proposed
  | RoadmapChecked
  | Unanswered
  | TalkLine
  | PassedItem;

// A chat as its page draws it.
export interface ChatView extends Omit<Chat, "events" | "seen" | "rewindable"> {
  // The plan whose own chat this is; null for the project's chat.
  readonly thread: string | null;
  readonly items: readonly ChatItem[];
  // How many points are asked now in each plan's own chat.
  readonly askedIn: ReadonlyMap<string, number>;
  readonly points: readonly Point[];
  readonly roadmap: Roadmap;
  // The plans of the project's parts, in the order they were started.
  readonly plans: readonly Plan[];
  readonly planning: Planning;
  // The name the session suggests for the project, while it waits for her: the latest
  // suggestion, unless she has named the project or kept its name since. The server reads the
  // same from the same list (server/chats/naming.ts).
  readonly suggested: {
    readonly id: string;
    readonly name: string;
    readonly text: string;
  } | null;
  // The working preference the session suggests, while she has not answered it. The server reads
  // the same from the same list (server/chats/offers.ts).
  readonly offered: { readonly id: string; readonly text: string } | null;
}

type Call = Extract<ChatEvent, { kind: "call" }>;

// Whether an item of the chat is something she wrote or answered.
const isHers = (item: ChatItem | undefined) =>
  (item?.kind === "message" && item.by === "person") || item?.kind === "answers";

// Draws a chat from its list of messages and calls, and from nothing else.
// `thread` names the plan whose own chat is drawn: its entries alone, with the points asked in it
// and how its own session stands. Null draws the project's chat. `step` narrows a plan's chat to
// the entries of one of its steps.
export function viewOf(
  { events, seen, rewindable, ...chat }: Chat,
  thread: string | null = null,
  step?: PlanStep,
): ChatView {
  const inStep =
    thread === null || step === undefined ? null : stepsOfEvents(visible(events), thread).of;
  const own = new Set(
    events
      .filter(
        (event) =>
          (event.thread ?? null) === thread && (inStep === null || inStep.get(event.id) === step),
      )
      .map((event) => event.id),
  );
  const shown = new Set(seen);
  // A plan's own chat goes back to any of her messages and answers in it, by taking back what
  // followed in it alone.
  const back = new Set(
    thread === null
      ? rewindable
      : events
          .filter(
            (event) =>
              event.thread === thread &&
              event.by === "person" &&
              (event.kind === "message" || (event.kind === "call" && event.tool === "respond")),
          )
          .map((event) => event.id),
  );
  const points = new Map<string, Point>();
  const words = new Map<string, string>();
  const settle = (id: string, how: Partial<Point>) => {
    const point = points.get(id);
    if (point) points.set(id, { ...point, ...how });
  };
  const titles = new Map<string, string>();
  const replaced = new Set<string>();
  const extended = extendedIn(events);
  const answers = new Map<string, Extract<Call, { tool: "answer" }>>();
  // The records she took back to decide them herself, and the records that took them back.
  const asked = new Set<string>();
  const takings = new Set<string>();
  const retracted = new Set<string>(supersededProposals(events));
  let suggested: ChatView["suggested"] = null;
  let offered: ChatView["offered"] = null;
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "ask-instead") {
      asked.add(event.record);
      takings.add(event.with);
    }
    if (event.tool === "add") {
      titles.set(event.record, event.title);
      for (const each of event.entries ?? []) titles.set(each.id, each.title);
      if (event.replaces) replaced.add(event.replaces);
    }
    if (event.tool === "retract") retracted.add(event.proposal);
    if (event.tool === "name-suggest")
      suggested = { id: event.id, name: event.name, text: event.text ?? "" };
    if (event.tool === "rename" || event.tool === "name-dismiss") suggested = null;
    if (event.tool === "preference-suggest") offered = { id: event.id, text: event.text };
    if (event.tool === "preference-answer" && event.of === offered?.id) offered = null;
    if (event.tool === "answer") answers.set(event.proposal, event);
    if (event.tool === "reopen") answers.delete(event.proposal);
  }
  const roadmap = roadmapOf(events);
  const planning = planningOf(events);
  const checks = checksOf(events);
  const names = new Map(roadmap.parts.map((part) => [part.id, part.name]));
  const todos = new Map(roadmap.todos.map((todo) => [todo.id, todo.text]));
  const items: ChatItem[] = [];
  // Where the items stood when the person last wrote or answered.
  let lastOwn = -1;
  const talks = talkLines();
  const passed = new Map(passedOn(events).map((each) => [each.id, each]));
  for (const event of events) {
    const { id, at } = event;
    const talk = talks.take(event);
    if (talk) {
      items.push(...talk);
      continue;
    }
    // The server reads a turn's start the same way (server/chats/instead.ts).
    if (
      event.by === "person" &&
      (event.kind === "message" ||
        event.tool === "respond" ||
        event.tool === "ask-instead" ||
        event.tool === "part-plan" ||
        event.tool === "part-again" ||
        event.tool === "run-resume" ||
        event.tool === "overturn" ||
        event.tool === "questions-confirm" ||
        event.tool === "questions-drop" ||
        event.tool === "talk-answer" ||
        event.tool === "answer")
    )
      lastOwn = items.length;
    if (event.kind === "message") {
      items.push({
        kind: "message",
        id,
        at,
        by: event.by,
        text: event.text,
        rewindable: back.has(id),
        follows: event.follows ?? null,
      });
      continue;
    }
    switch (event.tool) {
      case "pass-on":
      case "passed-on":
      case "pass-back":
      case "passed-back": {
        const matter = passed.get(event.tool === "pass-on" ? id : event.matter);
        if (!matter) break;
        const asks = event.tool === "pass-on" || event.tool === "passed-on";
        items.push({
          kind: "passed",
          id,
          at,
          what: (
            {
              "pass-on": "on",
              "passed-on": "arrived",
              "pass-back": "back",
              "passed-back": "answered",
            } as const
          )[event.tool],
          of: matter.of,
          text: event.text,
          needs: asks ? matter.needs : null,
          done: matter.answer !== null,
          there:
            event.tool === "pass-on"
              ? matter.arrived
              : event.tool === "passed-on"
                ? matter.id
                : null,
        });
        break;
      }
      case "term":
        words.set(id, event.word);
        items.push({
          kind: "notice",
          id,
          at,
          text:
            event.by === "person"
              ? `You changed what “${event.word}” means: ${event.means}`
              : `Defined the term “${event.word}”: ${event.means}`,
          ran: false,
        });
        break;
      case "term-confirm":
        items.push({
          kind: "notice",
          id,
          at,
          text: words.has(event.term)
            ? `You approved what “${words.get(event.term)}” means.`
            : "You approved a term's meaning.",
          ran: false,
        });
        break;
      case "term-remove":
        items.push({
          kind: "notice",
          id,
          at,
          text: words.has(event.term)
            ? `You removed the term “${words.get(event.term)}”.`
            : "You removed a term.",
          ran: false,
        });
        break;
      case "heading":
        items.push({ kind: "topic", id, at, title: event.title });
        break;
      case "look-up": {
        const last = items.at(-1);
        const source = { how: event.how, text: event.text };
        if (last?.kind === "looked-up") last.sources.push(source);
        else items.push({ kind: "looked-up", id, at, sources: [source] });
        break;
      }
      case "open-point":
        points.set(id, {
          id,
          text: event.text,
          choices: event.choices ?? [],
          recommended: event.recommended ?? null,
          why: event.why ?? null,
          means: event.means ?? [],
          notes: checks.ofPoint.get(id) ?? [],
          follows: event.follows ?? null,
          several: event.several === true,
          discussed: false,
          state: "open",
          answer: null,
          part: roadmap.ofPoint.get(id) ?? null,
          thread: event.thread ?? null,
          waits: event.later === true,
        });
        if (event.later)
          items.push({
            kind: "notice",
            id,
            at,
            text: `Left for later: “${event.text}”`,
            ran: false,
          });
        break;
      case "point-now":
        settle(event.point, { waits: false });
        items.push({
          kind: "notice",
          id,
          at,
          text: `Asked now: “${points.get(event.point)?.text ?? ""}”`,
          ran: false,
        });
        break;
      case "respond":
        items.push({
          kind: "answers",
          id,
          at,
          answers: event.answers.map((answer) => ({
            question: points.get(answer.point)?.text ?? "",
            ...draftOf(points.get(answer.point), answer.text),
          })),
          rewindable: back.has(id),
        });
        for (const answer of event.answers)
          settle(answer.point, { state: "answered", answer: answer.text, discussed: false });
        break;
      case "add": {
        // The record that takes one back for a question leaves no line of its own.
        if (takings.has(id)) break;
        // A record replaced before she wrote anything again was never hers to read.
        const earlier = items.findLastIndex(
          (item) => item.kind === "record" && item.record === event.replaces,
        );
        if (earlier > lastOwn) items.splice(earlier, 1);
        // A record that waits for her after its check settles nothing yet.
        if (!checks.ofRecord.has(event.record))
          for (const point of event.settles ?? []) settle(point, { state: "settled" });
        items.push({
          kind: "record",
          id,
          at,
          record: event.record,
          title: event.title,
          // What a later record took over shows there.
          entries: heldOf(event)
            .filter(({ key }) => !extended.has(key))
            .map(({ key, title }) => ({
              key,
              title,
              text: event.entries?.find((each) => each.id === key)?.text ?? event.text ?? null,
              part: roadmap.ofRecord.get(key) ?? null,
              also: roadmap.alsoOf.get(key) ?? [],
            })),
          area: event.area,
          basis: event.basis,
          seen: shown.has(id),
          replaced:
            replaced.has(event.record) || heldOf(event).every(({ key }) => extended.has(key)),
          asked: asked.has(event.record),
          check: checks.ofRecord.get(event.record) ?? null,
          noticed: checks.ofAssumed.get(event.record) ?? [],
          follows: event.follows ?? null,
          settles: (event.settles ?? []).length > 0,
          rests: (event.settles ?? []).flatMap((point) => {
            const asked = points.get(point);
            return asked?.answer == null
              ? []
              : [{ question: asked.text, ...draftOf(asked, asked.answer) }];
          }),
          merged: (event.merges ?? []).length > 0,
          running: false,
        });
        break;
      }
      case "propose": {
        const answer = answers.get(id);
        const runs = checks.ofProposal.get(id) ?? [];
        const clean = runs.length === 1 && runs[0]?.outcome === "clean";
        const since = events
          .slice(events.indexOf(event) + 1)
          .filter(
            (later) =>
              later.kind === "call" &&
              (CHANGES.includes(later.tool) || (later.tool === "add" && later.part)),
          ).length;
        if (runs.length > 0 && !clean)
          items.push({
            kind: "checked",
            id: `checked-${id}`,
            at,
            proposal: id,
            runs,
            waits: !answer,
          });
        items.push({
          kind: "action",
          id,
          at,
          operation: event.operation,
          title: event.operation === "roadmap" ? "Roadmap" : event.title,
          parts: roadmap.asked.get(id)?.length ?? 0,
          since: event.operation === "roadmap" ? since : 0,
          clean,
          text: event.text,
          state: answer
            ? answer.accept
              ? "done"
              : "declined"
            : retracted.has(id)
              ? "withdrawn"
              : event.operation === "project-rename"
                ? "declined"
                : "asks",
          made: answer?.made ?? null,
          value: event.value,
          waiting: 0,
          changed: answer ? 0 : (checks.changed.get(id) ?? 0),
          running: false,
          blocked: false,
          by: answer?.by ?? null,
          must: event.must ?? null,
        });
        break;
      }
      case "part-plan":
        items.push({ kind: "run", id, at, part: event.part });
        break;
      case "answer":
        break;
      case "check":
        if (event.of === "reply" && event.outcome === "found")
          items.push({
            kind: "unanswered",
            id,
            at,
            questions: event.findings.map((each) => each.text),
          });
        break;
      default: {
        // The roadmap stands beside the chat: a part and a change to one leave no line here.
        if (CHANGES.includes(event.tool)) break;
        if (event.tool === "settle-point") settle(event.point, { state: "settled" });
        if (event.tool === "discuss")
          settle(event.point, { state: "open", answer: null, discussed: true });
        const record = "record" in event ? event.record : "ref" in event ? event.ref : "";
        const about =
          event.tool === "settle-point" || event.tool === "discuss"
            ? points.get(event.point)?.text
            : event.tool === "todo-done"
              ? todos.get(event.todo)
              : "part" in event
                ? names.get(event.part ?? "")
                : titles.get(record);
        const text = noticeOf(event, about ?? "");
        if (text) items.push({ kind: "notice", id, at, text, ran: event.tool === "ran" });
      }
    }
  }
  // A point stops waiting once its part has a plan.
  const planned = new Set(roadmap.parts.filter((part) => part.task !== null).map((p) => p.id));
  // A point that waited for its part's plan is asked in the chat of that plan.
  const everywhere = [...points.values()].map((point) => ({
    ...point,
    thread: point.thread ?? (point.waits && planned.has(point.part ?? "") ? point.part : null),
    waits: point.waits && point.state === "open" && !planned.has(point.part ?? ""),
  }));
  const askedIn = new Map<string, number>();
  for (const point of everywhere)
    if (point.thread !== null && point.state === "open" && !point.waits)
      askedIn.set(point.thread, (askedIn.get(point.thread) ?? 0) + 1);
  const listed = everywhere.filter((point) => point.thread === thread);
  const live = thread === null ? null : chat.threads[thread];
  const asks = items.some(
    (item) => item.kind === "action" && item.state === "asks" && own.has(item.id),
  );
  const standing =
    thread === null
      ? {}
      : live
        ? { state: "working" as const, status: live.status, turn: live.turn }
        : asks
          ? { state: "asks" as const, status: "A proposal waits for your answer", turn: undefined }
          : { state: "idle" as const, status: "Ready", turn: undefined };
  const working = thread === null ? chat.state === "working" : live !== undefined;
  const waiting = listed.filter((point) => point.waits).length;
  const blocked = listed.some((point) => point.state !== "settled" && !point.waits);
  const shownItems = items
    .map((item, at) => {
      if (item.kind !== "action" && item.kind !== "record") return item;
      const running = working && at >= lastOwn;
      return item.kind === "action" && item.operation === "roadmap"
        ? { ...item, running, waiting, blocked: blocked && item.state === "asks" }
        : { ...item, running };
    })
    // The project's chat says where each part's planning is; the planning itself is elsewhere.
    .filter((item) =>
      item.kind === "talk"
        ? own.has(item.from) && talkLineShows(item)
        : own.has(item.id) || (thread === null && item.kind === "run"),
    );
  return {
    ...chat,
    ...standing,
    thread,
    askedIn,
    // In a plan's chat, which model a turn ran with is said only where the turn left no other
    // line: a talk's line of the session says it in its label.
    items:
      thread === null
        ? withoutRepeatedRan(shownItems)
        : withoutRepeatedRan(shownItems).filter(
            (item, at, all) =>
              !(item.kind === "notice" && item.ran && at > 0 && !isHers(all[at - 1])),
          ),
    points: listed,
    roadmap,
    plans: planning.plans,
    planning,
    suggested,
    offered,
  };
}
