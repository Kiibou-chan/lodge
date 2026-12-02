import { type Ask, findingsIn, JSON_ONLY, sentence } from "../chats/asking.ts";
import type { Preference, PreferenceFinding } from "./types.ts";

const KINDS = ["fixed", "project", "conflict"] as const;
const where = (each: Preference, project: string | null) =>
  each.scope === "all" ? "for all projects" : each.scope === project ? "for this project" : "";

const about = (
  fresh: Preference,
  others: readonly Preference[],
) => `The author of software projects works with an AI assistant that talks with them, writes down what is settled, and plans the work.
The author keeps sentences on how the assistant is to work with them. Some hold for all projects and some for one project; where two disagree, the one for the project wins there.

The new sentence, ${where(fresh, fresh.scope === "all" ? null : fresh.scope)}: "${fresh.text}"

${
  others.length > 0
    ? `The other sentences:\n${others.map((each) => `- "${each.text}" (${where(each, fresh.scope === "all" ? null : fresh.scope) || "for another project"})`).join("\n")}`
    : "There are no other sentences."
}

No sentence can change these fixed rules:
- A record counts as the author's own only where it restates the author's own words.
- Nothing with an effect happens without the author's yes: creating a plan, renaming the project, putting parts on the roadmap, or building.
- What the assistant writes is checked.

Questions:
fixed: Does the new sentence ask for something against a fixed rule?
project: Does the new sentence say what a project does, shows, or keeps, and not how the assistant works with the author? "The tool must work offline" does; "Ask me before you choose a database" does not.
conflict: Does the new sentence disagree with another sentence that holds in the same project, so that the assistant cannot follow both there? A sentence for another project never does.

A finding is one or two plain sentences in British English, said to the author as "you", and it calls the assistant "the session". For "fixed" it names the rule that stays. For "conflict" it quotes the other sentence, and says which of the two wins where one is for a project and the other for all projects.
${JSON_ONLY}: {"findings": [{"kind": "fixed" or "project" or "conflict", "finding": "<the finding>"}]}.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording, style, or vagueness.`;

// What a check finds about a new or changed preference: the gravest finding, or null where it
// finds nothing or cannot be read.
export async function checkPreference(
  ask: Ask,
  fresh: Preference,
  others: readonly Preference[],
): Promise<PreferenceFinding | null> {
  const found = await ask(about(fresh, others))
    .then(findingsIn)
    .catch(() => null);
  for (const kind of KINDS) {
    const hit = found?.find((each) => each["kind"] === kind && sentence(each) !== "");
    if (hit) return { kind, text: sentence(hit) };
  }
  return null;
}
