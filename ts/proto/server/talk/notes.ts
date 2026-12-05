// What the session of a plan's own chat is told about the talk before its next task.

import type { Listed } from "../../shared/planCalls.ts";
import type { Question } from "../../shared/questions.ts";
import { type Talk, talkOf } from "../../shared/talk.ts";
import { TALK_NAMES, TALK_TASKS, type TalkTask } from "../../shared/talkCalls.ts";

const LATER_NAMES = {
  plan: "the steps",
  shape: "the shape of the code",
  build: "the build",
} as const;

const waysNote = (asked: Talk["asked"][number]) =>
  asked.ways === undefined
    ? ""
    : ` Ways: ${asked.ways.map((way, index) => `${way.text} (${way.means}${index === asked.assumed ? "; assumed" : ""})`).join("; ")}.`;

// What a talk has settled, asks, and set aside, as lines.
export function talkStands(talk: Talk): readonly string[] {
  return [
    ...(talk.areas.length > 0
      ? [
          "  Its areas:",
          ...talk.areas.map(
            (area) =>
              `  - ${area.name} (${area.decides === "author" ? "the author decides" : "the sessions decide"}): ${area.belongs.join(", ")}`,
          ),
        ]
      : []),
    ...talk.settled.map(
      (each) =>
        `  - settled ${each.key} (${each.area}), ${each.thing}: ${each.text}${each.assumption ? " An assumption the author can overturn." : ""}${each.assumes === null ? "" : ` Assumes ${each.assumes}.`}`,
    ),
    ...talk.asked.map(
      (each) =>
        `  - asked of the author, ${each.key}${each.answered ? " (answered)" : ""}: ${each.text}${waysNote(each)}${each.reply === null ? ` Until then: ${each.would}` : ` The author answered: ${each.reply.text}`}`,
    ),
    ...talk.later.map((each) => `  - set aside for ${LATER_NAMES[each.for]}: ${each.thing}`),
  ];
}

// The talks of a plan up to one task, as the note gives what they left.
export function talksSoFar(
  events: readonly Listed[],
  of: string,
  upTo: TalkTask,
): readonly string[] {
  return TALK_TASKS.slice(0, TALK_TASKS.indexOf(upTo) + 1).flatMap((task) => {
    const talk = talkOf(events, of, task);
    return talk.started
      ? [
          `The talk before the ${TALK_NAMES[task]}${talk.done ? "" : ", which is not done"}:`,
          ...talkStands(talk),
          ...talk.left.map((entry) => `  - ${entry}`),
        ]
      : [];
  });
}

// What the turn's note says while the plan's next step is the talk before a task.
export function talkNext(
  name: string,
  of: string,
  task: TalkTask,
  talk: Talk,
  dropped: readonly Question[],
  others: readonly string[],
): string {
  const thing = `“${name}” (${of})`;
  const begin = talk.started
    ? talk.open === null
      ? "Take the last answer in: write down what it settles, go through what it brings up that nothing settles yet and put that on your list, then lay out the next matter with talk-say, or send talk-done once your list is empty."
      : "What you asked last has no answer yet. End your turn after your reply."
    : `Begin with the map of areas, talk-areas, "of": "${of}", "task": "${task}", then lay out the first matter with talk-say, with your list of what is still to ask in "toAsk", and end your turn after a one-line reply. Read every record of this part, and with search what the project settled about the parts that rely on this one, before you draw the map.`;
  return [
    `Next is the talk before the ${TALK_NAMES[task]} of ${thing}, under the rules of the talk. ${begin}`,
    ...(talk.toAsk.length > 0
      ? ["Your list of what is still to ask:", ...talk.toAsk.map((each) => `  - ${each}`)]
      : []),
    ...(others.length > 0
      ? [
          "The other parts of the roadmap, which may rely on this one. Read their records with show, and ask in the talk what each needs of this part:",
          ...others,
        ]
      : []),
    ...(dropped.length > 0
      ? [
          "The author set the earlier list of detail questions aside to talk them through. Take each up in the talk of the task it belongs to:",
          ...dropped.map((each) => `  - ${each.text}`),
        ]
      : []),
  ].join("\n");
}
