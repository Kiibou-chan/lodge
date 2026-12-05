// What a plan's session is told about the round its part is in, and about the rework the part is
// a stage of or that holds its building.

import { fixedChecks } from "../../shared/fixedChecks.ts";
import { type Plan, planningOf } from "../../shared/plans.ts";
import { talkOf } from "../../shared/talk.ts";
import { TALK_TASKS } from "../../shared/talkCalls.ts";
import type { ChatLog } from "./log.ts";

// A later round: what it is for, how its contract, talks, steps, and shape start, and what the
// earlier rounds built and settled.
function roundLines(log: ChatLog, plan: Plan): readonly string[] {
  if (plan.parent !== null || plan.again === null) return [];
  const built = plan.earlier.at(-1);
  const settled = TALK_TASKS.flatMap((task) =>
    talkOf(log.events, plan.of, task).before.map(
      (each) => `  - ${task}, ${each.key}: ${each.text}`,
    ),
  );
  return [
    `This is round ${plan.round} of “${plan.name}”. Its earlier rounds are built, and the author took it up again for this: ${plan.again.text}`,
    "The round builds on what is there. Its contract starts as the built one. Send the whole contract with contract. Keep each unchanged line word for word. Give each changed line `was` with the place of the built line it replaces, and add the new lines. A line you keep is not asked again, because the author approved it in an earlier round.",
    "Each talk is only about what changes. What the talks of earlier rounds settled stands as given, unless the change touches it. Settle such a thing again with talk-settle and its key.",
    "Name only the steps this round builds. The shape of the code starts as built. Send it whole, with what this round adds or changes.",
    ...(built
      ? [
          "The contract as built:",
          ...built.lines.map((line, at) => `  - line ${at + 1}: ${line.text}`),
          `The steps built before: ${plan.earlier.flatMap((round) => round.steps.map((step) => `${step.id} “${step.name}”`)).join(", ") || "none"}.`,
        ]
      : []),
    ...(settled.length > 0 ? ["What earlier talks settled:", ...settled] : []),
  ];
}

// A stage of a rework: what a stage is and its fixed checks. A part of the features while a
// rework goes on: that its building is held.
function reworkLines(log: ChatLog, plan: Plan): readonly string[] {
  const planning = planningOf(log.events);
  const { roadmaps } = planning;
  const roadmap = roadmaps.list.find((each) => each.id === roadmaps.of(plan.part));
  if (roadmap === undefined || roadmap.kind === "features") {
    const going = planning.heldBy(plan.part);
    return going
      ? [
          `Building the features is held while the rework “${going.name}” is under way. Plan as usual. Nothing of this part is built until the rework is finished.`,
        ]
      : [];
  }
  const checks = fixedChecks(planning).flatMap((each) => [
    `  “${each.name || each.id}”:`,
    ...each.lines.map((line) => `    - ${line.text}`),
  ]);
  return [
    `“${plan.name}” is a stage of the rework “${roadmap.name}”: ${roadmap.text}`,
    "A stage reworks the code as it is and changes nothing a person who uses the project would notice. Its contract says what is better in the code after it. Write each line so that it can be checked.",
    'Every contract of the features is its fixed check: each must still hold after this stage. The page shows "All contracts of the features still hold." above the stage\'s lines, so no line of yours says it.',
    ...(checks.length > 0 ? ["The contracts of the features:", ...checks] : []),
  ];
}

// What the project's session is told of the roadmaps beside the features, where there are any:
// each rework with its stages and how far it is, and whether it holds the building.
export function roadmapsNote(log: ChatLog): string {
  const planning = planningOf(log.events);
  const { roadmaps, names } = planning;
  const reworks = roadmaps.list.filter((each) => each.kind === "rework");
  if (reworks.length === 0) return "";
  const going = planning.holding;
  const STATES = {
    draft: "its stages wait for the author's approval",
    going: "under way",
    done: "finished",
  } as const;
  return [
    "",
    "Roadmaps beside the features:",
    ...reworks.map((each) => {
      const stages = roadmaps
        .parts(each.id)
        .map((part) => `${part.id} “${names.get(part.id) ?? part.id}” (${part.state})`);
      return `- ${each.id}, the rework “${each.name}”, ${STATES[planning.roadmapState(each.id)]}: ${stages.join(", ") || "no stages yet"}.`;
    }),
    going
      ? `Building the features is held while “${going.name}” is under way. A feature wish is planned now and built after it.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export const roundNote = (log: ChatLog, plan: Plan): readonly string[] => [
  ...roundLines(log, plan),
  ...(plan.parent === null ? reworkLines(log, plan) : []),
];
