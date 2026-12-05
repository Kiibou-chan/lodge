// The checks a model answers: the tests judged once written, and at the end of the step what was
// built against what was agreed, against earlier work, and against the rules for code and the
// author's say in choices. Each is one question to a model with no tools.
import type { BuildEntry, Found, JudgedCheck } from "../../../shared/build.ts";
import { findingsIn, JSON_ONLY, sentence } from "../../chats/asking.ts";
import { readWorktreeFile } from "../files.ts";
import type { JudgeAsk } from "./ask.ts";
import { type Context, testsOf, writtenIn } from "./context.ts";
import type { Checked } from "./plain.ts";

const FILE_LENGTH = 6000;
const FRAME =
  "A builder, a model with file tools and a shell, builds one step of a software project. lodge checks its work at checkpoints. You answer one check, and you read only this text.";
const ANSWER = (more = "") =>
  `${JSON_ONLY}: {"findings": [{"finding": "<the finding>"${more}}]}.
An empty list means nothing is wrong. Report only what you are sure of, and leave out style and wording.
A finding is one or two plain sentences in British English that names the file and what is wrong. Write each finding to the builder, as "you".
Quote the line of the file that shows what is wrong. Mark what you could not check as unchecked.`;
const list = (lines: readonly string[]) =>
  lines.length > 0 ? lines.map((line) => `- ${line}`).join("\n") : "- (none)";

async function filesIn(folder: string, paths: readonly string[]) {
  const texts = await Promise.all(
    paths.map(async (path) => {
      const file = await readWorktreeFile(folder, path, FILE_LENGTH);
      return file === null ? null : `=== ${path}\n${file.text}${file.truncated ? "\n…" : ""}`;
    }),
  );
  return texts.filter((each) => each !== null).join("\n\n") || "(no files)";
}
const rowOf = ({ row, contract }: Context) => `The step: ${row.name}
What it builds: ${row.text}
How one sees that it is built: ${row.shows}
What the part can do when it is built:
${list(contract)}`;
const settled = ({ records, answers }: Context) => `What the author settled for this step:
${list(records)}
What the author wrote to builders of this step:
${list(answers)}`;
const choicesIn = (entries: readonly BuildEntry[]) =>
  entries.flatMap((entry) =>
    entry.kind === "choice"
      ? [
          `${entry.id}: ${entry.text} Why: ${entry.why}${entry.area ? ` Area: ${entry.area}.` : ""} Dropped: ${entry.dropped.map((each) => `${each.text} (${each.why})`).join("; ") || "nothing"}`,
        ]
      : [],
  );

async function prompts(context: Context, check: JudgedCheck): Promise<string> {
  const { folder, entries, point } = context;
  switch (check) {
    case "tests-judged":
      return `${FRAME}
${rowOf(context)}

The builder wrote the tests of “${point.thing ?? "the step"}” and reports that they fail:
${await filesIn(folder, testsOf(entries, point.thing))}

Questions:
A: Does a test stand for neither a line of what the part can do nor what the step builds or how it is seen?
B: Can an assertion of a test never fail, whatever the code does: it checks a constant, a value the test set itself, or nothing?
${ANSWER()}`;
    case "agreed":
      return `${FRAME}
${rowOf(context)}
${settled(context)}
The steps of the plan after this step, which it must not build:
${list(context.later)}

What the builder wrote:
${await filesIn(folder, writtenIn(entries))}

Questions:
A: Does what was written leave out something the step says it builds, or something by which one sees it is built?
B: Does it do something that neither the step, what the part can do, nor what the author settled asks for?
C: Does it build something of a later step?
${ANSWER()}`;
    case "earlier-work":
      return `${FRAME}
What earlier steps built, as their builders said:
${list(context.earlier)}

Files the builder read and did not write, which earlier steps left:
${await filesIn(
  folder,
  [...new Set(entries.flatMap((entry) => (entry.kind === "read" ? [entry.path] : [])))].filter(
    (path) => !writtenIn(entries).includes(path),
  ),
)}

What this builder wrote:
${await filesIn(folder, writtenIn(entries))}

Questions:
A: Is something built another way than earlier steps built the same kind of thing: how data is kept, how names are formed, how tests are written, or how files are divided?
B: Does it build again something an earlier step built already?
${ANSWER()}`;
    case "rules-choices":
      return `${FRAME}
The rules for code of this project, each with its ID and its reason:
${list(context.rules.map((rule) => `${rule.id}: ${rule.text} (${rule.why})`))}
${settled(context)}
${
  point.point === "step"
    ? `The choices the builder made, each with its ID:\n${list(choicesIn(entries))}\n`
    : ""
}
What the builder wrote:
${await filesIn(folder, point.point === "step" ? writtenIn(entries) : point.files)}

Questions:
A: Does the code break a rule? Where keeping a rule would conflict with what the author settled or wrote, what the author settled or wrote takes priority over the rule. Then the code is right, and you report the clash itself with "about": "clash", written to the author as "you".
${point.point === "step" ? 'B: For each choice: would a person who uses the finished project notice which way was taken, in what it does, shows, keeps, or asks of them? Then report it with "about": "author" and "choice": its ID, and say in one sentence to the author what they would notice.\n' : ""}${ANSWER(', "rule": "<the ID of the rule it cites>" where it cites one, "about": "clash" or "author" where it is one, "choice": "<its ID>" where it is one')}`;
  }
}

// What the round before found at this checkpoint, for the judge to read once more.
const again = (context: Context, check: JudgedCheck) => {
  const before = context.before.filter(
    (each) => each.check === check && each.found.about === undefined,
  );
  return `

Earlier at this checkpoint this check found the following, and the builder changed the code or answered:
${list(before.map((each) => `${each.found.text} The builder answered: ${each.answer ?? "nothing"}`))}
Report only those findings that still apply to the code now, and nothing new.`;
};

// One judged check, with the cost of its answer. A finding about a choice carries the choice's ID.
export async function judge(
  ask: JudgeAsk,
  context: Context,
  check: JudgedCheck,
): Promise<Checked & { readonly cost: { tokens: number | null; dollars: number | null } }> {
  const prompt =
    (await prompts(context, check)) + (context.point.round > 1 ? again(context, check) : "");
  const read = READS[check];
  const asked = await ask(prompt).catch(() => null);
  const found = asked === null ? null : findingsIn(asked.answer);
  const cost = asked?.cost ?? { tokens: null, dollars: null };
  if (found === null) return { check, read, found: [], failed: true, cost };
  return {
    check,
    read,
    cost,
    found: found.flatMap((each): Omit<Found, "id">[] => {
      const text = sentence(each);
      if (text === "") return [];
      const about =
        each["about"] === "clash"
          ? "clash"
          : each["about"] === "author" || each["about"] === "hers"
            ? "hers"
            : undefined;
      const choice = typeof each["choice"] === "string" ? each["choice"] : undefined;
      const rule = context.rules.find((one) => one.id === each["rule"])?.id;
      return [
        {
          text,
          ...(about ? { about } : {}),
          ...(choice ? { choice } : {}),
          ...(rule ? { rule } : {}),
        },
      ];
    }),
  };
}

// What each judged check reads, in one line.
const READS: Readonly<Record<JudgedCheck, string>> = {
  "tests-judged": "the new tests against the step and what the part can do",
  agreed: "the written files against the step, its records, and the later steps",
  "earlier-work": "the written files against what earlier steps built",
  "rules-choices": "the written files and the builder's choices against the rules for code",
};
