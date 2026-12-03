import { OTHER_AREA, type Owner } from "../../../shared/areas.ts";
import type { Planning } from "../../../shared/plans.ts";
import { sortedQuestions } from "../../../shared/questions.ts";
import { confirmQuestions, keepAnswerAsRule, sortQuestion } from "../../api/chat.ts";
import { readSettings } from "../../api/settings.ts";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

// The detail questions of a plan sorted by her areas, with the names of the areas, and what she
// does with them: move one, confirm the list, keep an answer as a rule for code.
export function useQuestions(
  project: string,
  planning: Planning,
  of: string,
  onChanged: () => void,
) {
  const settings = useLoad(() => readSettings({ project }), [project], "Your areas did not load");
  const action = useAction("The list of questions was not changed");
  const areas = settings.data?.areas ?? [];
  const owner = (area: string): Owner =>
    areas.find((each) => each.id === area)?.owner ??
    areas.find((each) => each.id === OTHER_AREA)?.owner ??
    "author";
  const list = planning.questions(of, owner);
  const questions = sortedQuestions(
    list.questions,
    areas.map((each) => each.id),
  );
  const act = (what: () => Promise<unknown>) =>
    void action.run(async () => {
      await what();
      onChanged();
    });
  const hers = questions.filter((each) => each.by === "author").map((each) => each.id);
  const sessions = questions.filter((each) => each.by === "session").map((each) => each.id);
  return {
    list,
    questions,
    settings,
    action,
    pending: action.pending || !settings.data,
    nameOf: (area: string) => areas.find((each) => each.id === area)?.name ?? "Fits no area",
    move: (question: string, to: Owner) => act(() => sortQuestion(project, of, question, to)),
    keep: (question: string) => act(() => keepAnswerAsRule(project, question)),
    confirm: () => act(() => confirmQuestions(project, of, hers, sessions)),
    hers,
  };
}
