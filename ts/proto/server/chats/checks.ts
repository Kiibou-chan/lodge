import type { Checked } from "../debug/types.ts";
import type { Seeder } from "../seed/agent.ts";
import { restsOn } from "./answered.ts";
import type {
  AssumedAsked,
  Checkers,
  EntriesAsked,
  MergedAsked,
  PointAsked,
  RecordAsked,
} from "./checkers.ts";
import { standingHeld } from "./entries.ts";
import type { ChatLog } from "./log.ts";
import { withEntries } from "./noting.ts";
import type { ChatEvent, Verdict } from "./types.ts";

type Events = readonly ChatEvent[];
// One check of the running turn: what it looks at, and its verdict once it has one.
interface Run {
  // assumed: a record the session concluded itself, checked for whether it was the session's to
  // settle. entries: a record's entries, checked for whether each is read on its own, which is
  // for the session alone. merged: a record that folds entries into one, checked for whether it
  // says what they said.
  readonly of: "record" | "point" | "reply" | "assumed" | "entries" | "merged";
  // The record, the open point, or for a reply the text that was checked.
  readonly about: string;
  readonly title: string;
  readonly quote?: string;
  // The words her confirmation carries once the check finds nothing.
  readonly words?: string;
  readonly verdict: Promise<Verdict>;
  // Whether a record that came out clean has been confirmed with the person's words.
  confirmed?: boolean;
  // The verdict, once the check has ended.
  found?: Verdict;
}
// A check whose finding stands: the session has not answered it by changing what it wrote.
interface Standing extends Omit<Run, "verdict" | "confirmed"> {
  readonly found: Verdict;
  // Whether the finding is shown to the person; one about a record's reasoning alone is not.
  readonly holds: boolean;
}
// Whether a verdict keeps a record from being confirmed: its reasoning is the session's text, so
// a finding about that alone does not.
const holds = (found: Verdict) =>
  found.outcome === "failed" || found.findings.some((each) => each.reasoning !== true);

const calls = (events: Events) => events.flatMap((event) => (event.kind === "call" ? [event] : []));
// What the person wrote from one event of the chat on, and what the session made since: her
// messages and her answers, each answer with the point it answers.
function writtenFrom(events: Events, from: number) {
  const points = new Map(
    calls(events).flatMap((call) => (call.tool === "open-point" ? [[call.id, call.text]] : [])),
  );
  const said: string[] = [];
  const made: string[] = [];
  for (const event of events.slice(from)) {
    if (event.kind === "message") {
      if (event.by === "person") said.push(event.text);
    } else if (event.tool === "respond")
      for (const answer of event.answers)
        said.push(`(answering “${points.get(answer.point) ?? ""}”) ${answer.text}`);
    else if (event.tool === "add") made.push(`Written down: ${event.title}`);
    else if (event.tool === "open-point") made.push(`Asked: ${event.text}`);
  }
  return { said, made };
}
const EARLIER = 6;
interface Found {
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  readonly quote: { readonly text: string } | null;
}
// The decisions the person made in the project that a search finds for a record, without the ones
// this chat wrote and without bare confirmations: each as a line, with her words where it has them.
async function earlierBy(
  log: ChatLog,
  seeder: Seeder,
  { title, text }: { readonly title: string; readonly text: string },
): Promise<readonly string[]> {
  const own = new Set(
    calls(log.events).flatMap((call) => (call.tool === "add" ? call.record : [])),
  );
  const found = (await seeder
    .agent("search", {
      query: `${title} ${text}`,
      filters: { kind: "decision", decidedBy: seeder.who },
      limit: EARLIER + own.size,
    })
    .catch(() => ({ items: [] }))) as unknown as { readonly items: readonly Found[] };
  return found.items
    .filter((each) => !own.has(each.id) && !each.title.startsWith("Confirms "))
    .slice(0, EARLIER)
    .map(
      ({ title: named, statement, quote }) =>
        `${named}: ${statement}${quote ? ` (the author's words: “${quote.text}”)` : ""}`,
    );
}
// What the person wrote since the session's last reply, and what the session made since.
const sinceReply = (events: Events) =>
  writtenFrom(
    events,
    events.findLastIndex((event) => event.kind === "message" && event.by === "session") + 1,
  );
// Whether the session took back what a check looked at: a record it replaced, a point it settled.
const takenBack = (events: Events, run: Run) =>
  (run.of === "entries" && !standingHeld(events).some((held) => held.record === run.about)) ||
  calls(events).some(
    (call) =>
      (run.of !== "point" && call.tool === "add" && call.replaces === run.about) ||
      (run.of === "point" && call.tool === "settle-point" && call.point === run.about),
  );

const NAMES = {
  record: "Record",
  point: "Open point",
  reply: "Your reply",
  assumed: "Record of your own",
  entries: "Entries of record",
  merged: "Merged record",
} as const;
// What a session is told once about the findings of its turn.
function told(standing: readonly Standing[]): string {
  return [
    "Checks of this turn found the following. Each finding is worded to the author.",
    ...standing.flatMap((each) =>
      each.found.findings.map((finding) =>
        each.of === "reply"
          ? `- ${NAMES.reply}: the author asked “${finding.text}”, and nothing in this turn answers it.`
          : `- ${NAMES[each.of]} ${each.about} “${each.title}”: ${finding.text}`,
      ),
    ),
    "Fix what you agree with, and leave what you find wrong. Handle each kind of finding as follows.",
    "- A record: replace it so that it says only what the author's words say, with the quote.",
    '- A point you open about a record that keeps its finding carries "about": the record\'s ID, so that the answer of the author reaches it.',
    "- What you added where a person who uses the project would notice it: open an open-point with means and no recommendation.",
    "- What you added where it only changes how the project is built: a record of your own without a quote.",
    "- A record whose reasoning only is found wrong: replace it with the same text and a corrected why.",
    "- A record of your own that a person who uses the project would notice: replace it with a record that keeps only what they would not notice.",
    "- For the rest of that record, open an open-point with means and no recommendation. Where nothing is left, leave the record, since the page shows the finding under it and the author can take it back.",
    "- An open point: settle it with settle-point and the reason, and open a better one.",
    "- An open point that cannot wait: open it again without later.",
    "- An open point that recommends where the author decides: open it again with means and without recommended.",
    "- An entry that is not read on its own: replace its record with a title and a text that are, and the same quote.",
    "- An entry that belongs in another one: merge it with merge, giving the entry it belongs in as into.",
    "- A merged record that says more or less than the entries before: replace it with a text that says what they said.",
    "- A question of the author's: answer it in your reply, or take it up as an open point.",
    "- Where the author wanted to discuss something, talk about it in your reply, and call discuss where it is about an open point.",
    "Then send say again. What the checks still find then is shown to the author.",
  ].join("\n");
}

// The checks of what a session writes in a turn. They run beside its calls, and its reply waits
// for them: what they found goes to the session once, and what still stands after that is kept
// in the chat's list for the person. Without checkers nothing is checked.
export function turnChecks(
  checkers: Checkers | undefined,
  traced?: (project: string, entry: Checked) => void,
) {
  const running = new Map<string, Run[]>();
  const runsOf = (project: string) => {
    const runs = running.get(project) ?? [];
    running.set(project, runs);
    return runs;
  };
  // Takes a check into the turn's runs, and notes for the debug view how it ended.
  const begin = (project: string, run: Run) => {
    runsOf(project).push(run);
    const { of, about, title } = run;
    void run.verdict.then((found) => {
      run.found = found;
      traced?.(project, {
        kind: "checked",
        of,
        about,
        title,
        ...found,
        waits: of !== "entries" && of !== "reply" && holds(found),
      });
    });
  };
  // Waits for every check, confirms the records that came out clean, and answers what stands.
  const settled = async (log: ChatLog, seeder: Seeder): Promise<readonly Standing[]> => {
    const standing: Standing[] = [];
    for (const run of runsOf(log.key)) {
      const found = await run.verdict;
      if (takenBack(log.events, run)) continue;
      if (found.outcome !== "clean")
        standing.push({ ...run, found, holds: run.of !== "entries" && holds(found) });
      const words = run.of === "record" || run.of === "merged";
      const said = run.words ?? run.quote;
      if (!holds(found) && words && said !== undefined && !run.confirmed) {
        run.confirmed = true;
        await seeder.confirm(run.about, said);
      }
    }
    return standing;
  };
  // Checks a reply against the person's questions, once for each text.
  const reply = (log: ChatLog, text: string) => {
    const runs = runsOf(log.key);
    const { said, made } = sinceReply(log.events);
    if (!checkers || runs.some((run) => run.of === "reply" && run.about === text)) return;
    const earlier = runs.findIndex((run) => run.of === "reply");
    if (earlier >= 0) runs.splice(earlier, 1);
    if (said.some((each) => each.includes("?")))
      begin(log.key, {
        of: "reply",
        about: text,
        title: "",
        verdict: checkers.reply({ said, made, reply: text }),
      });
  };
  return {
    on: checkers !== undefined,
    record(
      log: ChatLog,
      seeder: Seeder,
      record: string,
      asked: Omit<RecordAsked, "said" | "earlier">,
      words: string,
    ) {
      if (!checkers) return;
      begin(log.key, {
        of: "record",
        about: record,
        title: asked.title,
        quote: asked.quote,
        words,
        verdict: earlierBy(log, seeder, asked).then((earlier) =>
          checkers.record({ ...asked, said: writtenFrom(log.events, 0).said, earlier }),
        ),
      });
    },
    assumed(log: ChatLog, record: string, asked: AssumedAsked) {
      if (!checkers) return;
      begin(log.key, {
        of: "assumed",
        about: record,
        title: asked.title,
        verdict: checkers.assumed(asked),
      });
    },
    entries(log: ChatLog, record: string, title: string, asked: EntriesAsked) {
      if (!checkers) return;
      begin(log.key, {
        of: "entries",
        about: record,
        title,
        verdict: checkers.entries(asked),
      });
    },
    merged(log: ChatLog, record: string, asked: MergedAsked, quote: string | undefined) {
      if (!checkers) return;
      begin(log.key, {
        of: "merged",
        about: record,
        title: asked.merged.title,
        ...(quote !== undefined ? { quote } : {}),
        verdict: checkers.merged(asked),
      });
    },
    point(log: ChatLog, point: string, asked: PointAsked) {
      if (!checkers) return;
      begin(log.key, {
        of: "point",
        about: point,
        title: asked.text,
        verdict: checkers.point(asked),
      });
    },
    // What the session is told before its reply is taken; null where the checks found nothing.
    async look(log: ChatLog, seeder: Seeder, text: string): Promise<string | null> {
      reply(log, text);
      const found = (await settled(log, seeder)).filter((each) => each.found.outcome === "found");
      return found.length > 0 ? told(found) : null;
    },
    // Ends the turn's checks: what still stands is kept in the chat's list, a reply's last.
    async close(log: ChatLog, seeder: Seeder, text: string | null) {
      if (text !== null) reply(log, text);
      const standing = await settled(log, seeder);
      running.delete(log.key);
      return () => {
        // A check of the session's own record that could not be run says nothing about it.
        const kept = standing.filter(
          (each) => each.holds && (each.of !== "assumed" || each.found.outcome === "found"),
        );
        for (const { of, about, quote, found } of kept) {
          // What a merged record lost or added shows under the record.
          if (of === "entries") continue;
          log.put({
            kind: "call",
            by: "session",
            tool: "check",
            of: of === "merged" ? "record" : of,
            about: of === "reply" ? "" : about,
            ...(quote !== undefined && of !== "merged" ? { quote } : {}),
            ...found,
          });
        }
      };
    },
    // The checks of the running turn as they stand: each with its verdict once it has one.
    running: (project: string) =>
      runsOf(project).map(({ of, about, title, found }) => ({
        of,
        about,
        title,
        ...(found ?? { outcome: "running" as const, findings: [] }),
      })),
    // The records the running turn's checks hold for the person so far; with a seeder, once
    // every check has ended.
    async held(log: ChatLog, seeder?: Seeder) {
      if (seeder) await settled(log, seeder);
      return runsOf(log.key).flatMap(({ of, about, title, found }) =>
        found && holds(found) && (of === "record" || of === "merged")
          ? [{ record: about, title, findings: found.findings.map((each) => each.text) }]
          : [],
      );
    },
    // Forgets the checks of a turn that was stopped or rewound away.
    drop: (project: string) => void running.delete(project),
    // Checks a record against the person's words once more, at her asking, and confirms it where
    // it comes out clean.
    async again(log: ChatLog, seeder: Seeder, record: string) {
      const last = calls(log.events).findLast(
        (call) => call.tool === "check" && call.of === "record" && call.about === record,
      );
      if (!checkers || last?.tool !== "check" || last.quote === undefined) return;
      const shown = await seeder.agent("show", {
        ref: record,
        reasoning: false,
        provenance: false,
      });
      const { title, statement } = shown["level1"] as { title: string; statement: string };
      const added = calls(log.events).find((call) => call.tool === "add" && call.record === record);
      const text = withEntries(statement, added?.tool === "add" ? added.entries : undefined);
      const found = await checkers.record({
        quote: last.quote,
        said: writtenFrom(log.events, 0).said,
        earlier: await earlierBy(log, seeder, { title, text }),
        title,
        text,
        asked: [],
      });
      const settles = added?.tool === "add" ? (added.settles ?? []) : [];
      if (!holds(found))
        await seeder.confirm(record, restsOn(log.events, settles, last.quote).words);
      log.put({
        kind: "call",
        by: "person",
        tool: "check",
        of: "record",
        about: record,
        quote: last.quote,
        ...(holds(found) ? found : { outcome: "clean" as const, findings: [] }),
      });
    },
  };
}
export type TurnChecks = ReturnType<typeof turnChecks>;
