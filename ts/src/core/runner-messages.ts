import { PROJECT_NAME } from "./project-name.ts";
import {
  BRIEF_LIMIT,
  CLOUD_ID,
  FRAME_LIMIT,
  type FrameProblem,
  type FromRunner,
  isRunnerEnd,
  LIVE_LIMIT,
  type Parsed,
  REASON_LIMIT,
  REFUSALS,
  type ToRunner,
} from "./runner-frames.ts";
import { type AgentKind, MAX_DEPTH, MODES } from "./runner-modes.ts";
import { isMachineId, isWorkItemId } from "./work-items.ts";

type Fields = { readonly [field: string]: unknown };
// A field's problem, or null when the value is good.
type Check = (value: unknown, message: Fields) => string | null;
// null, an agent's text within the limit, or a runner code of the set, with no other field.
const endReason: Check = (v) => {
  const r = (typeof v === "object" && v !== null && !Array.isArray(v) ? v : {}) as Fields;
  const only = (field: string) => Object.keys(r).length === 2 && Object.hasOwn(r, field);
  const text = r["text"];
  return v === null ||
    (r["by"] === "agent" &&
      only("text") &&
      typeof text === "string" &&
      text.length <= REASON_LIMIT) ||
    (r["by"] === "runner" && only("code") && isRunnerEnd(r["code"]))
    ? null
    : `must be null, an agent's text of at most ${REASON_LIMIT} characters, or a runner code`;
};
const HEX_KEY = /^[0-9a-f]{64}$/u;
// Neither may begin with "-", so neither can read as a flag.
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$/u;
const VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/u;

function bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}
function isAgent(value: unknown): value is AgentKind {
  return typeof value === "string" && Object.hasOwn(MODES, value);
}
function modeOf(kind: AgentKind, mode: unknown): boolean {
  return kind === "cloud" ? mode === "" : typeof mode === "string" && MODES[kind].includes(mode);
}
const item =
  (prefix: "k" | "r"): Check =>
  (v) =>
    typeof v === "string" && isWorkItemId(prefix, v) ? null : `must be a ${prefix}- ID`;
const session = item("r");
const task = item("k");
const matching =
  (pattern: RegExp, what: string): Check =>
  (v) =>
    typeof v === "string" && pattern.test(v) ? null : `must be ${what}`;
const count: Check = (v) =>
  Number.isSafeInteger(v) && (v as number) >= 0 ? null : "must be a whole number from 0";
const cloud: Check = (v) =>
  v === null || (typeof v === "string" && CLOUD_ID.test(v)) ? null : "must be null or a cloud ID";
const live: Check = (v) =>
  Array.isArray(v) &&
  v.length <= LIVE_LIMIT &&
  new Set(v).size === v.length &&
  v.every((s) => typeof s === "string" && isWorkItemId("r", s))
    ? null
    : `must be a list of at most ${LIVE_LIMIT} distinct r- IDs`;
const OVER_BRIEF = "over 1 MiB";
const START: { readonly [field: string]: Check } = {
  session,
  project: (v) =>
    typeof v === "string" && PROJECT_NAME.pattern.test(v) ? null : `must be ${PROJECT_NAME.what}`,
  task,
  agent: (v) => (isAgent(v) ? null : "must be claude-code, codex, or cloud"),
  brief: (v) =>
    typeof v !== "string" || v === ""
      ? "must be a text that is not empty"
      : bytes(v) > BRIEF_LIMIT
        ? OVER_BRIEF
        : null,
  token: (v, m) =>
    m["agent"] !== "claude-code"
      ? v === null
        ? null
        : "must be null for any agent but Claude Code"
      : typeof v === "string" && TOKEN.test(v)
        ? null
        : "must be a session token for Claude Code",
  mode: (v, m) => (modeOf(m["agent"] as AgentKind, v) ? null : "must be a mode of the agent"),
  starter: (v) =>
    v === "person" || (typeof v === "string" && isWorkItemId("r", v))
      ? null
      : "must be person or an r- ID",
  root: task,
  depth: (v) =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_DEPTH
      ? null
      : `must be a whole number from 0 to ${MAX_DEPTH}`,
};
const TO_RUNNER: { readonly [type: string]: { readonly [field: string]: Check } } = {
  challenge: { proof: matching(HEX_KEY, "64 lowercase hex characters") },
  welcome: {
    machine: (v) => (typeof v === "string" && isMachineId(v) ? null : "must be an m- ID"),
    live,
  },
  start: START,
  say: {
    session,
    upTo: count,
    text: (v) => (typeof v === "string" && v !== "" ? null : "must be a text that is not empty"),
    cloud,
  },
  stop: { session },
  ping: {},
};
const FROM_RUNNER: { readonly [type: string]: { readonly [field: string]: Check } } = {
  hello: {
    version: matching(VERSION, "a version"),
    live,
    agents: (v) =>
      typeof v === "object" &&
      v !== null &&
      !Array.isArray(v) &&
      Object.entries(v).every(([kind, mode]) => isAgent(kind) && modeOf(kind, mode))
        ? null
        : "must map each enabled agent to one of its modes",
    key: matching(HEX_KEY, "64 lowercase hex characters"),
  },
  started: {
    session,
    mode: (v) =>
      v === "" || Object.values(MODES).some((modes) => modes.includes(v as string))
        ? null
        : "must be a mode",
    cloud,
  },
  refused: {
    session,
    reason: (v) =>
      (REFUSALS as readonly unknown[]).includes(v) ? null : "must be a refusal reason",
  },
  reply: { session, text: (v) => (typeof v === "string" ? null : "must be a text") },
  relayed: { session, upTo: count },
  declined: { session, upTo: count },
  exited: {
    session,
    code: (v) => (v === null || Number.isInteger(v) ? null : "must be a whole number or null"),
    reason: endReason,
  },
  pong: {},
};

function parse<T>(
  text: string,
  shapes: { readonly [type: string]: { readonly [field: string]: Check } },
): Parsed<T> {
  const framing = (why: string): Parsed<T> => ({
    kind: "refused",
    why,
    problem: "frame",
    type: null,
    field: null,
    session: null,
  });
  if (text.length > FRAME_LIMIT || bytes(text) > FRAME_LIMIT) return framing("frame: over 2 MiB");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    // Bun answers deep nesting without throwing; another engine may throw RangeError.
    if (!(error instanceof Error)) throw error;
    return framing("frame: not JSON");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return framing("frame: not an object");
  const message = value as Fields;
  const type = message["type"];
  const id = message["session"];
  const session = typeof id === "string" && isWorkItemId("r", id) ? id : null;
  if (typeof type !== "string" || !Object.hasOwn(shapes, type))
    return {
      kind: "refused",
      why: "type: unknown",
      problem: "type",
      type: null,
      field: null,
      session,
    };
  const refused = (problem: FrameProblem, field: string | null, why: string): Parsed<T> => ({
    kind: "refused",
    why,
    problem,
    type,
    field,
    session,
  });
  const shape = shapes[type] as { readonly [field: string]: Check };
  for (const field of Object.keys(message))
    if (field !== "type" && !Object.hasOwn(shape, field))
      return refused("unknown-field", null, "unknown field");
  for (const [field, check] of Object.entries(shape)) {
    if (!Object.hasOwn(message, field)) return refused("missing", field, `${field}: missing`);
    const problem = check(message[field], message);
    if (problem !== null)
      return refused(
        problem === OVER_BRIEF ? "too-long" : "invalid",
        field,
        `${field}: ${problem}`,
      );
  }
  return { kind: "parsed", message: message as T };
}
export function parseToRunner(text: string): Parsed<ToRunner> {
  return parse(text, TO_RUNNER);
}
export function parseFromRunner(text: string): Parsed<FromRunner> {
  return parse(text, FROM_RUNNER);
}
export function frame(message: ToRunner | FromRunner): string {
  return JSON.stringify(message);
}
