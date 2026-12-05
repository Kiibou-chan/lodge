// What a plan's session is told about the round its part is in, and about the rework the part is
// a stage of or that holds its building.
import { type Plan, planningOf } from "../../shared/plans.ts";
import { FEATURES } from "../../shared/roadmapCalls.ts";
import { reworkGoing, roadmapState, roadmapsOf } from "../../shared/roadmaps.ts";
import { talkOf } from "../../shared/talk.ts";
import { TALK_TASKS } from "../../shared/talkCalls.ts";
import type { ChatLog } from "./log.ts";

// A later round: what it is for, how its contract, talks, rows, and shape start, and what the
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
    "The round builds on what is there. Its contract starts as the built one: send the whole contract with contract, keep each line it does not change word for word, give a line that changes a built line `was`, the place of that line, and add what is new. A line you keep is not asked again.",
    "Each talk is only about what changes. What the talks of earlier rounds settled stands as given unless the change touches it; settle such a thing again with talk-settle and its key.",
    "Name only the rows this round builds. The shape of the code starts as built: send it whole, with what this round adds or changes.",
    ...(built
      ? [
          "The contract as built:",
          ...built.lines.map((line, at) => `  - line ${at + 1}: ${line.text}`),
          `The rows built before: ${plan.earlier.flatMap((round) => round.steps.map((step) => `${step.id} “${step.name}”`)).join(", ") || "none"}.`,
        ]
      : []),
    ...(settled.length > 0 ? ["What earlier talks settled:", ...settled] : []),
  ];
}

// A stage of a rework: what a stage is and its fixed checks. A part of the features while a
// rework goes on: that its building is held.
function reworkLines(log: ChatLog, plan: Plan): readonly string[] {
  const roadmaps = roadmapsOf(log.events);
  const planning = planningOf(log.events);
  const roadmap = roadmaps.list.find((each) => each.id === roadmaps.of(plan.part));
  if (roadmap === undefined || roadmap.kind === "features") {
    const going = reworkGoing(roadmaps, planning.plans);
    return going
      ? [
          `Building the features is held while the rework “${going.name}” goes on. Plan as usual; nothing of this part is built until the rework is finished.`,
        ]
      : [];
  }
  const checks = roadmaps
    .parts(FEATURES)
    .filter((part) => part.state !== "dropped")
    .flatMap((part) => {
      const lines = planning.contracts.get(part.id)?.lines ?? [];
      return lines.length === 0
        ? []
        : [
            `  “${planning.names.get(part.id) ?? part.id}”:`,
            ...lines.map((line) => `    - ${line.text}`),
          ];
    });
  return [
    `“${plan.name}” is a stage of the rework “${roadmap.name}”: ${roadmap.text}`,
    "A stage reworks the code as it is and changes nothing a person who uses the project would notice. Its contract says what is better in the code after it, in lines that can be checked.",
    'Every contract of the features is its fixed check: each must still hold after this stage. The page shows "All contracts of the features still hold." above the stage\'s lines, so no line of yours says it.',
    ...(checks.length > 0 ? ["The contracts of the features:", ...checks] : []),
  ];
}

// What the project's session is told of the roadmaps beside the features, where there are any:
// each rework with its stages and how far it is, and whether it holds the building.
export function roadmapsNote(log: ChatLog): string {
  const roadmaps = roadmapsOf(log.events);
  const { plans, names } = planningOf(log.events);
  const reworks = roadmaps.list.filter((each) => each.kind === "rework");
  if (reworks.length === 0) return "";
  const going = reworkGoing(roadmaps, plans);
  const STATES = {
    draft: "its stages wait for the author's go",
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
      return `- ${each.id}, the rework “${each.name}”, ${STATES[roadmapState(roadmaps, plans, each.id)]}: ${stages.join(", ") || "no stages yet"}.`;
    }),
    going
      ? `Building the features is held while “${going.name}” is under way: a feature wish is planned now and built after it.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export const roundNote = (log: ChatLog, plan: Plan): readonly string[] => [
  ...roundLines(log, plan),
  ...(plan.parent === null ? reworkLines(log, plan) : []),
];
