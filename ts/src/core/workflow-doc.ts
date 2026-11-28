import { MAX_DEPTH, MAX_LIVE_PER_ROOT } from "./runner-modes.ts";
import { TaskKind } from "./tasks.ts";
import { hasHidden } from "./text.ts";
import {
  type Acts,
  type ChecklistItem,
  type ClaimKind,
  END_STEP,
  type MovesOn,
  type StartRules,
  type Step,
  type Workflow,
  type WorkflowProblem,
} from "./workflow.ts";
import { checkWorkflow, MAX_STEPS } from "./workflow-check.ts";
import { quote } from "./workflow-names.ts";
import { loadYaml, YamlError } from "./yamlio.ts";

type Report = (message: string) => void;
type Fields = Map<string, unknown>;
const TOP_KEYS = ["kind", "steps", "start"];
const STEP_KEYS = [
  "name",
  "acts",
  "moves_on",
  "reviews",
  "starts",
  "runs_on",
  "takes",
  "gives",
  "on_fail",
  "then",
  "checklist",
  "requires",
];
const START_KEYS = ["may_start", "max_depth", "max_live"];
const THRESHOLDS = ["important", "minor", "none"] as const;
const CLAIMS: readonly ClaimKind[] = ["commit", "pushed", "merged", "gate"];
const STARTS = ["lodge", "suggest", "hand"] as const;
const REQUIRES = ["reported", "checked"] as const;
const REVIEWS = /^[1-5]$/u;
const COUNT = /^(?:0|[1-9][0-9]{0,8})$/u;

function unknownKeys(map: Fields, allowed: readonly string[], what: string, report: Report): void {
  for (const key of map.keys()) if (!allowed.includes(key)) report(`unknown ${what} ${quote(key)}`);
}
function text(map: Fields, key: string, report: Report): string | null {
  const value = map.get(key);
  if (value === undefined) return null;
  if (typeof value === "string") return value;
  report(`'${key}' must be a text`);
  return null;
}
function texts(value: unknown, what: string, report: Report): readonly string[] {
  if (value === undefined) return [];
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value;
  report(`${what} must be a list of texts`);
  return [];
}
function closed<T extends string>(
  map: Fields,
  key: string,
  values: readonly T[],
  fallback: T,
  report: Report,
): T {
  const value = text(map, key, report);
  if (value === null) return fallback;
  const known = values.find((v) => v === value);
  if (known !== undefined) return known;
  report(`unknown '${key}' value ${quote(value)}`);
  return fallback;
}
function readActs(value: string): Acts {
  if (value === "owner" || value === "member") return { kind: "person-role", role: value };
  if (value === "lodge") return { kind: "lodge" };
  if (value.startsWith("person:")) return { kind: "person", name: value.slice("person:".length) };
  return { kind: "agent", role: value };
}
function readMovesOn(value: unknown, report: Report): MovesOn {
  const next: MovesOn = { kind: "next" };
  if (value === undefined || value === "next") return next;
  if (value === "go") return { kind: "go" };
  if (typeof value === "string") {
    report(`unknown 'moves_on' value ${quote(value)}`);
    return next;
  }
  if (!(value instanceof Map) || value.size !== 1) {
    report("'moves_on' must be 'go', 'next', or a mapping with exactly one key");
    return next;
  }
  const [key, inner] = [...(value as Fields).entries()][0] as [string, unknown];
  if (key === "no_findings_above") {
    const above = THRESHOLDS.find((t) => t === inner);
    if (above) return { kind: "findings", above };
    report(`unknown threshold ${quote(String(inner))}`);
  } else if (key === "check") {
    if (inner === "children_done") return { kind: "children-done" };
    report(`unknown check ${quote(String(inner))}`);
  } else report(`unknown 'moves_on' key ${quote(key)}`);
  return next;
}
function readChecklist(value: unknown, report: Report): readonly ChecklistItem[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    report("'checklist' must be a list");
    return [];
  }
  const items: ChecklistItem[] = [];
  value.forEach((entry: unknown, i) => {
    if (typeof entry === "string") items.push({ item: entry, check: null });
    else if (entry instanceof Map) {
      unknownKeys(entry, ["item", "check"], "checklist key", report);
      const item = entry.get("item");
      const check = entry.get("check");
      const claim = CLAIMS.find((c) => c === check) ?? null;
      if (check !== undefined && claim === null) report(`unknown check ${quote(String(check))}`);
      if (typeof item === "string") items.push({ item, check: claim });
      else report(`checklist item ${i + 1} has no 'item' text`);
    } else report(`checklist item ${i + 1} must be a text or a mapping`);
  });
  return items;
}
function readReviews(map: Fields, movesOn: MovesOn, report: Report): number {
  const value = map.get("reviews");
  if (value === undefined) return 1;
  if (movesOn.kind !== "findings") {
    report("'reviews' only on a 'no_findings_above' step");
    return 1;
  }
  if (typeof value === "string" && REVIEWS.test(value)) return Number(value);
  report("'reviews' must be an integer from 1 to 5");
  return 1;
}
function readStep(map: Fields, name: string, then: string, report: Report): Step {
  unknownKeys(map, STEP_KEYS, "key", report);
  const movesOn = readMovesOn(map.get("moves_on"), report);
  return {
    name,
    acts: readActs(text(map, "acts", report) ?? "lodge"),
    movesOn,
    reviews: readReviews(map, movesOn, report),
    starts: closed(map, "starts", STARTS, "hand", report),
    runsOn: text(map, "runs_on", report) ?? "any-runner",
    takes: texts(map.get("takes"), "'takes'", report),
    gives: texts(map.get("gives"), "'gives'", report),
    onFail: text(map, "on_fail", report),
    // biome-ignore lint/suspicious/noThenProperty: a step name from the document, never a function.
    then: text(map, "then", report) ?? then,
    checklist: readChecklist(map.get("checklist"), report),
    requires: closed(map, "requires", REQUIRES, "reported", report),
  };
}
function readCount(map: Fields, key: string, fallback: number, report: Report): number {
  const value = map.get(key);
  if (value === undefined) return fallback;
  if (typeof value === "string" && COUNT.test(value)) return Number(value);
  report(`'${key}' must be an integer written in digits`);
  return fallback;
}
function readStart(value: unknown, report: Report): StartRules {
  const rules = { mayStartRoles: {}, maxDepth: MAX_DEPTH, maxLive: MAX_LIVE_PER_ROOT };
  if (value === undefined) return rules;
  if (!(value instanceof Map)) {
    report("'start' must be a mapping");
    return rules;
  }
  unknownKeys(value, START_KEYS, "'start' key", report);
  const may = value.get("may_start");
  const entries: [string, readonly string[]][] = [];
  if (may instanceof Map)
    for (const [key, roles] of may as Fields)
      entries.push([key, texts(roles, `'may_start' entry ${quote(key)}`, report)]);
  else if (may !== undefined) report("'may_start' must be a mapping");
  return {
    mayStartRoles: Object.fromEntries(entries),
    maxDepth: readCount(value, "max_depth", rules.maxDepth, report),
    maxLive: readCount(value, "max_live", rules.maxLive, report),
  };
}
function readSteps(value: unknown, report: Report, problems: WorkflowProblem[]): Step[] {
  if (value === undefined) report("'steps' is required");
  else if (!Array.isArray(value)) report("'steps' must be a list");
  else if (value.length === 0) report("a workflow needs at least one step");
  if (!Array.isArray(value)) return [];
  const names = value.map((entry: unknown) => {
    const name = entry instanceof Map ? entry.get("name") : undefined;
    return typeof name === "string" ? name : null;
  });
  const steps: Step[] = [];
  value.forEach((entry: unknown, i) => {
    const name = names[i] ?? null;
    if (!(entry instanceof Map)) report(`step ${i + 1} must be a mapping`);
    else if (name === null) report(`step ${i + 1} has no 'name' text`);
    else {
      const onStep: Report = (message) => problems.push({ step: name, message });
      steps.push(readStep(entry, name, names[i + 1] ?? END_STEP, onStep));
    }
  });
  return steps;
}
const MAX_LENGTH = 65536;
const LAYOUT = new Set(["\t", "\n", "\r"]);
function hiddenProblem(source: string): string | null {
  let line = 1;
  for (const point of source) {
    if (point === "\n") line += 1;
    else if (!LAYOUT.has(point) && hasHidden(point)) {
      const code = (point.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0");
      return `line ${line} holds a hidden character U+${code}`;
    }
  }
  return null;
}
// A workflow is answered only when its form reads and checkWorkflow finds nothing.
export function parseWorkflow(source: string): Workflow | readonly WorkflowProblem[] {
  if (source.length > MAX_LENGTH)
    return [
      { step: null, message: `a workflow document is at most ${MAX_LENGTH} characters long` },
    ];
  const hidden = hiddenProblem(source);
  if (hidden !== null) return [{ step: null, message: hidden }];
  let root: unknown;
  try {
    root = loadYaml(source);
  } catch (error) {
    if (!(error instanceof YamlError)) throw error;
    const where = error.line === null ? "" : ` at line ${error.line}`;
    return [{ step: null, message: `not readable as YAML${where}: ${error.message}` }];
  }
  if (!(root instanceof Map))
    return [
      { step: null, message: "the document must be a mapping of 'kind', 'steps', and 'start'" },
    ];
  const listed = root.get("steps");
  if (Array.isArray(listed) && listed.length > MAX_STEPS)
    return [
      {
        step: null,
        message: `a workflow has at most ${MAX_STEPS} steps; this one has ${listed.length}`,
      },
    ];
  const problems: WorkflowProblem[] = [];
  const report: Report = (message) => problems.push({ step: null, message });
  unknownKeys(root, TOP_KEYS, "key", report);
  const kind = root.get("kind");
  const known = Object.values(TaskKind).find((k) => k === kind);
  if (kind === undefined) report("'kind' is required");
  else if (typeof kind !== "string") report("'kind' must be a text");
  else if (known === undefined) report(`unknown kind ${quote(kind)}`);
  const steps = readSteps(root.get("steps"), report, problems);
  const start = readStart(root.get("start"), report);
  if (problems.length > 0 || known === undefined) return problems;
  const workflow: Workflow = { kind: known, steps, start };
  const meaning = checkWorkflow(workflow);
  return meaning.length > 0 ? meaning : workflow;
}
