// What the session of a plan's own chat is told about the plan's detail questions: the areas they
// fall under, and what to do next with the list.
import type { OwnedArea } from "../../shared/areas.ts";
import type { Question, QuestionList } from "../../shared/questions.ts";

const OWNER_WORDS = { author: "the author's", session: "yours" } as const;

// The areas of the project with who decides the questions of each.
export const areasNote = (areas: readonly OwnedArea[]) =>
  [
    "",
    "The areas of detail questions in this project, by ID, with who decides their questions:",
    ...areas.map(
      (area) => `- ${area.id} “${area.name}” (${OWNER_WORDS[area.owner]}): ${area.what}`,
    ),
  ].join("\n");

const listed = (questions: readonly Question[]) =>
  questions.map((each) => `  - ${each.id}: ${each.text}`).join("\n");

// What the turn's note says while the plan's next task is its detail questions.
export function questionsNext(name: string, of: string, list: QuestionList): string {
  const thing = `“${name}” (${of})`;
  switch (list.stage) {
    case "listing":
      return `Next are the detail questions of ${thing}. Before the contract, name each question of how it is built that you see with question, "of": "${of}". Give each question its "area", its "text", the "ways" to answer it each with "why", and "pick", the index of the way you would take. Then send questions-ready, and end your turn after your reply, because the author sorts the list and confirms it.`;
    case "sorting":
      return "The list of detail questions waits for the author to sort and confirm it. End your turn after your reply, because nothing more is asked until they have.";
    case "asking":
      return "The author's detail questions are asked and wait for their answers. End your turn after your reply, because the contract is proposed once each is answered.";
    default: {
      const theirs = list.questions.filter((each) => each.by === "author" && each.point === null);
      const yours = list.questions.filter(
        (each) => each.by === "session" && each.decision === null,
      );
      return [
        "The author confirmed the list of detail questions.",
        theirs.length > 0
          ? `Ask each of the author's with open-point, "about" the question's ID, and its ways as "choices" with the one you would take as "recommended". End your turn after your reply, because the author answers next:\n${listed(theirs)}`
          : "",
        yours.length > 0
          ? `Decide each of yours with decide, "of": "${of}", "level": "plan". Give "question" its ID, "text" the way you take, "why", and "dropped" the ways you did not take with why:\n${listed(yours)}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");
    }
  }
}
