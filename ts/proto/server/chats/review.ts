import type { Seeder } from "../seed/agent.ts";
import { heldRecords } from "./held.ts";
import type { Judge } from "./judge.ts";
import type { ChatLog } from "./log.ts";
import { recordsOf } from "./roadmap.ts";
import { standing } from "./standing.ts";
import type { Found, Verdict } from "./types.ts";

// What a check finds about the roadmap a session is about to propose: the parts on the list and
// the ones it asks the go for, each with the statements of its records and its open points.
export async function reviewRoadmap(
  judge: Judge,
  seeder: Seeder,
  log: ChatLog,
  project: string,
): Promise<Verdict> {
  const { parts, ofPoint } = standing(log);
  const held = heldRecords(log.events);
  const settled = new Set(
    log.events.flatMap((event) =>
      event.kind !== "call"
        ? []
        : event.tool === "settle-point"
          ? [event.point]
          : event.tool === "add" && !held.has(event.record)
            ? (event.settles ?? [])
            : [],
    ),
  );
  const open = log.events.flatMap((event) =>
    event.kind === "call" && event.tool === "open-point" && !settled.has(event.id) ? [event] : [],
  );
  const statement = async (record: string, title: string) => {
    const shown = await seeder
      .agent("show", { ref: record, reasoning: false, provenance: false })
      .catch(() => null);
    return (shown?.["level1"] as { statement?: string } | undefined)?.statement ?? title;
  };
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
        records: await Promise.all(
          recordsOf(log, part).map((each) => statement(each.record, each.title)),
        ),
        points: open.filter((point) => ofPoint.get(point.id) === part.id).map((p) => p.text),
      })),
    ),
  );
}

// What a session is told once when the check found something in the roadmap it proposes.
export function sentBack(log: ChatLog, findings: readonly Found[]): string {
  const names = new Map(standing(log).parts.map((part) => [part.id, part.name]));
  return [
    "Not proposed yet. A check of the roadmap found:",
    ...findings.map(
      (each) => `- ${each.part ?? ""} "${names.get(each.part ?? "") ?? ""}": ${each.text}`,
    ),
    "Fix what you agree with, and leave what you find wrong. Change a part in place with part-edit, part-move, and place; or call withdraw-parts, which takes back every part you named, and name them again. Then propose the roadmap again. What the check still finds then is shown to the author on the part.",
  ].join("\n");
}
