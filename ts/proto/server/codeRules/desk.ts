// The rules for code: the starting set, rules a project or all projects added, and where each is
// switched on or off. A project's switch wins over the switch for all projects.
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  CODE_RULE_KINDS,
  type CodeRule,
  type CodeRuleKind,
  type RuleInForce,
} from "../../shared/codeRules.ts";
import { STARTING_CODE_RULES } from "./rules.ts";

const FILE = join(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "code-rules.json",
);
// What the person changed: the rules she added, and her switches by project ("" for all).
interface Kept {
  readonly added: readonly CodeRule[];
  readonly switched: Readonly<Record<string, Readonly<Record<string, boolean>>>>;
}
const ALL = "";

export const codeRuleKeep = {
  async read(): Promise<Kept> {
    const file = Bun.file(FILE);
    return (await file.exists()) ? ((await file.json()) as Kept) : { added: [], switched: {} };
  },
  async save(kept: Kept) {
    await mkdir(join(FILE, ".."), { recursive: true });
    await Bun.write(FILE, JSON.stringify(kept, null, 1));
  },
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function codeRuleDesk(start: Kept, save: (kept: Kept) => Promise<void>) {
  let kept = start;
  // Every rule one place sees: all projects' rules, and the project's own where it is one.
  const seen = (project: string | null): readonly RuleInForce[] =>
    [...STARTING_CODE_RULES, ...kept.added]
      .filter((rule) => rule.project === null || rule.project === project)
      .map((rule) => {
        const here = kept.switched[project ?? ALL]?.[rule.id];
        const all = kept.switched[ALL]?.[rule.id];
        return { ...rule, on: here ?? all ?? true, switchedHere: here !== undefined };
      });
  const inForce = (project: string): readonly CodeRule[] => seen(project).filter((rule) => rule.on);
  const change = async (next: Kept) => {
    kept = next;
    await save(kept);
  };
  return {
    // The rules a builder of the project keeps to.
    inForce,
    // The rules of how the code is divided, as a planner's instructions end with them.
    plannerText(project: string) {
      const rules = inForce(project).filter((rule) => rule.kind === "architecture");
      if (rules.length === 0) return "";
      const lines = rules.map((rule) => `- ${rule.text} (${rule.why})`).join("\n");
      return `\n\n## Rules for how the code is divided\n\nThe shape of the code keeps to these rules of the project:\n\n${lines}\n`;
    },
    // The desk's answer to one of its operations, or undefined for any other.
    async answer(operation: string, body: Readonly<Record<string, unknown>>) {
      const project = typeof body["project"] === "string" ? body["project"] : null;
      switch (operation) {
        case "code-rules":
          return { rules: seen(project) };
        case "code-rule-switch": {
          const scope = project ?? ALL;
          const id = String(body["id"]);
          if (!seen(project).some((rule) => rule.id === id))
            throw new Error("This rule is no longer there. Reload the page.");
          await change({
            ...kept,
            switched: {
              ...kept.switched,
              [scope]: { ...kept.switched[scope], [id]: body["on"] === true },
            },
          });
          return {};
        }
        case "code-rule-add": {
          const kind = body["kind"] as CodeRuleKind;
          if (text(body["text"]) === "" || text(body["why"]) === "")
            throw new Error("A rule needs its sentence and why. Write both, and add it again.");
          if (!CODE_RULE_KINDS.includes(kind))
            throw new Error("Choose what the rule is about, and add it again.");
          const rule: CodeRule = {
            id: `own-${kept.added.length + 1}`,
            text: text(body["text"]),
            why: text(body["why"]),
            kind,
            when: body["when"] === "thing" ? "thing" : "step",
            project,
          };
          await change({ ...kept, added: [...kept.added, rule] });
          return {};
        }
        default:
          return undefined;
      }
    },
  };
}
