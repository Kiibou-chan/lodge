// What the seat and the check of a plan's talk know of the project: its parts, the plan with its
// contract, steps, and records, and what the plan's talks have left so far.
import { type Plan, planningOf } from "../../shared/plans.ts";
import type { TalkTask } from "../../shared/talkCalls.ts";
import type { ChatLog } from "../chats/log.ts";
import { recordsFor } from "../chats/planning.ts";
import { recordsOf } from "../chats/roadmap.ts";
import { standing } from "../chats/standing.ts";
import type { Seeder } from "../seed/agent.ts";
import { talksSoFar } from "./notes.ts";

const statement = async (seeder: Seeder, record: string) => {
  const shown = await seeder
    .agent("show", { ref: record, reasoning: true, provenance: false })
    .catch(() => null);
  const level = shown?.["level1"] as { statement?: string; reasoning?: string } | undefined;
  return [level?.statement, level?.reasoning].filter(Boolean).join(" Why: ") || "(not readable)";
};

export async function talkBrief(
  seeder: Seeder,
  log: ChatLog,
  project: string,
  plan: Plan,
  task: TalkTask,
): Promise<string> {
  const planning = planningOf(log.events);
  const records = recordsFor(log, plan);
  return [
    `# The project: ${project}`,
    "",
    "## Parts of the roadmap",
    ...(
      await Promise.all(
        standing(log)
          .parts.filter((part) => part.state !== "dropped")
          .map(async (part) => [
            `- ${part.id} “${part.name}”: ${part.text}`,
            ...(part.id === plan.part
              ? []
              : await Promise.all(
                  recordsOf(log, part).map(
                    async (each) =>
                      `  - rests on ${each.ref}: ${await statement(seeder, each.ref)}`,
                  ),
                )),
          ]),
      )
    ).flat(),
    "",
    `## What is planned: ${plan.of} “${plan.name}”${plan.parent === null ? "" : `, a subpart of “${planning.names.get(plan.parent) ?? plan.parent}”`}`,
    plan.text,
    "",
    "### Its contract as it stands",
    ...(plan.contract.lines.length > 0
      ? plan.contract.lines.map((line, at) => `- L${at + 1}: ${line.text}`)
      : ["(none yet)"]),
    "",
    "### Its steps",
    ...(plan.steps.length > 0
      ? plan.steps.map(
          (step, at) =>
            `- ${at + 1}. “${step.name}” (${step.sub ? "subpart" : "step"}): ${step.text}${step.sub ? "" : ` How one sees that it is built: ${step.shows}`}`,
        )
      : ["(none yet)"]),
    "",
    "### The records it may build",
    ...(await Promise.all(
      records.map(async (record) => `- ${record}: ${await statement(seeder, record)}`),
    )),
    "",
    "### What its talks have left so far",
    ...talksSoFar(log.events, plan.of, task),
  ].join("\n");
}
