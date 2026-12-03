// An answer of the author's to a detail question, kept as a rule for code of the project.
import { isCall, type Listed } from "../../shared/planCalls.ts";
import { questionsOf } from "../../shared/questions.ts";

// Keeps one rule for code for a project: its sentence and why it holds.
type KeepAsRule = (project: string, text: string, why: string) => Promise<unknown>;

interface Deps {
  readonly events: (project: string) => readonly Listed[];
  // The store of rules for code; without it nothing is kept.
  readonly keepAsRule?: KeepAsRule | undefined;
}
type Answered = Listed & { readonly answers?: readonly { point: string; text: string }[] };

// The author's last answer to a detail question of a project, with the question.
function answerTo(events: readonly Listed[], question: string) {
  const asked = events.find((event) => isCall(event, "question") && event.id === question);
  if (!asked || !isCall(asked, "question")) return null;
  const { point } =
    questionsOf(events, asked.of).questions.find((each) => each.id === question) ?? {};
  const text = events
    .flatMap((event) => (event.tool === "respond" ? ((event as Answered).answers ?? []) : []))
    .findLast((answer) => answer.point === point)?.text;
  return text === undefined ? null : { question: asked.text, text };
}

export function questionRuleDesk({ events, keepAsRule }: Deps) {
  return {
    async answer(operation: string, body: Readonly<Record<string, unknown>>): Promise<unknown> {
      if (operation !== "question-rule") return undefined;
      const project = String(body["project"]);
      const answered = answerTo(events(project), String(body["question"]));
      if (!answered)
        throw new Error("This question has no answer of yours yet. Answer it in the chat first.");
      if (!keepAsRule)
        throw new Error(
          "The answer was not kept as a rule: rules for code are not in this prototype yet.",
        );
      await keepAsRule(project, answered.text, `Your answer to “${answered.question}”`);
      return {};
    },
  };
}
