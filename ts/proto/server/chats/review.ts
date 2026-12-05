import { planningOf } from "../../shared/plans.ts";
import type { Seeder } from "../seed/agent.ts";
import type { Judge } from "./judge.ts";
import type { ChatLog } from "./log.ts";
import { openPoints, waitingPoints } from "./points.ts";
import { recordsOf } from "./roadmap.ts";
import { standing } from "./standing.ts";
import type { Found, Verdict } from "./types.ts";

const NEED_WORDS = {
  contract: "the contract of",
  shape: "the shape of the code of",
  built: "built, before it is built:",
  "built-first": "built, before it is planned:",
} as const;

// What a check finds about the roadmap a session is about to propose: the parts on the list and
// the ones it asks the go for, each with the statements of its records and its open points.
export async function reviewRoadmap(
  judge: Judge,
  seeder: Seeder,
  log: ChatLog,
  project: string,
): Promise<Verdict> {
  const { parts, ofPoint } = standing(log);
  const open = openPoints(log.events);
  const waits = new Set(waitingPoints(log.events).map((point) => point.id));
  const statement = async (record: string, title: string) => {
    const shown = await seeder
      .agent("show", { ref: record, reasoning: false, provenance: false })
      .catch(() => null);
    return (shown?.["level1"] as { statement?: string } | undefined)?.statement ?? title;
  };
  const names = new Map(parts.map((part) => [part.id, part.name]));
  const { contracts } = planningOf(log.events);
  const listed = parts.filter((part) => part.state === "on" || part.state === "proposed");
  if (!listed.some((part) => part.state === "proposed")) return { outcome: "clean", findings: [] };
  return judge(
    project,
    await Promise.all(
      listed.map(async (part) => ({
        id: part.id,
        name: part.name,
        text: part.text,
        fresh: part.state === "proposed",
        contract: (contracts.get(part.id)?.lines ?? []).map((line) => line.text),
        records: await Promise.all(
          recordsOf(log, part).map(async (each) => ({
            text: await statement(each.ref, each.title),
            also: each.also.flatMap((other) => names.get(other) ?? []),
          })),
        ),
        points: open
          .filter((point) => ofPoint.get(point.id) === part.id)
          .map((point) => ({ text: point.text, waits: waits.has(point.id) })),
        needs: (part.needs ?? []).map(({ on, of }) => `${NEED_WORDS[of]} "${names.get(on) ?? on}"`),
      })),
    ),
  );
}

// What a session is told once when the check found something in the roadmap it proposes.
// `again` is the second time in a turn, after which the findings go to the author.
export function sentBack(log: ChatLog, findings: readonly Found[], again = false): string {
  const names = new Map(standing(log).parts.map((part) => [part.id, part.name]));
  return [
    again
      ? "Not proposed yet. After your changes the check of the roadmap finds:"
      : "Not proposed yet. A check of the roadmap found:",
    ...findings.map(
      (each) => `- ${each.part ?? ""} "${names.get(each.part ?? "") ?? ""}": ${each.text}`,
    ),
    "Fix what you agree with, and leave what you find wrong.",
    "Where a finding comes from one record that two parts each build a portion of, fix the record and not the part's line.",
    "Put the record into the other part as well with share.",
    "Replace the record with entries, one for each part, only where it says two separate things that read as well apart.",
    "Change a part in place with part-edit, part-move, and place.",
    "Or call withdraw-parts, which takes back every part you named, and name them again.",
    "A part's line says only what the part is. Answer a finding by changing the part or its records, never by a sentence in the line about a record, another part, or the check.",
    "Then propose the roadmap again.",
    again
      ? 'This is the last time the proposal comes back: what the check finds after this is shown to the author on the part. For each finding that stays, open an open-point with "about": the part\'s ID that asks the author what the finding names, before your reply.'
      : "The proposal comes back once more where the check still finds something.",
  ].join("\n");
}
