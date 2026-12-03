import type { CodeRule, CodeRuleKind } from "../../shared/codeRules.ts";

const rule = (
  id: string,
  kind: CodeRuleKind,
  text: string,
  why: string,
  when: CodeRule["when"] = "step",
): CodeRule => ({ id, kind, text, why, when, project: null });

// The rules every project starts with; a project adds its own and switches any of them off.
export const STARTING_CODE_RULES: readonly CodeRule[] = [
  rule(
    "one-purpose",
    "architecture",
    "Each module has one purpose that its name says.",
    "A reader finds a behaviour by its name and changes it in one place.",
  ),
  rule(
    "edges",
    "architecture",
    "Reading and writing files, the network, and the clock happen at the edges; the logic in between takes values and returns values.",
    "Logic without side effects is tested without set-up and reused without surprises.",
  ),
  rule(
    "no-cycles",
    "architecture",
    "Modules do not import each other in a ring.",
    "A ring makes each module of it impossible to understand or test alone.",
  ),
  rule(
    "small-files",
    "architecture",
    "A file stays under 300 lines.",
    "A short file is read in one sitting, and a long one usually holds two purposes.",
  ),
  rule(
    "test-first",
    "workflow",
    "The tests of a thing are written and seen to fail before the thing.",
    "A test that never failed may not test anything.",
    "thing",
  ),
  rule(
    "earlier-tests",
    "workflow",
    "The tests of earlier steps are not changed to make a step pass.",
    "Those tests are what earlier steps promised; changing them breaks the promise silently.",
  ),
  rule(
    "no-new-library",
    "workflow",
    "A library is added only where writing the same would take more than a page of code.",
    "Every library is code the project keeps up without having written it.",
  ),
  rule(
    "plain-names",
    "code",
    "Names say what a thing is in the words of the records, without abbreviations.",
    "The records and the code then read as one, and a search for a word finds both.",
  ),
  rule(
    "comments-facts",
    "code",
    "A comment states a fact about the code and never tells how it came to be.",
    "The history of a change belongs to version control, and a narrating comment goes stale.",
    "thing",
  ),
  rule(
    "errors-say",
    "code",
    "An error says what did not happen and what the person can do.",
    "A person who meets an error can act on it without reading the code.",
  ),
];
