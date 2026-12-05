// The tools a real session has in a project's chat, as the session's command line lists them.
// What each one is for is said in the session's instructions; a line here is a reminder.
import { BUILD_TOOLS } from "./buildTools.ts";
import { ROADMAP, ROUND_TOOLS, WAS } from "./roundTools.ts";
import { SHAPE_MORE, THING_MORE } from "./shapeTools.ts";

type Property = Readonly<Record<string, unknown>>;
export type Where = "folder" | "list" | "project" | "plan" | "build";
export interface SessionTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: {
    readonly type: "object";
    readonly properties: Readonly<Record<string, Property>>;
    readonly required: readonly string[];
    readonly additionalProperties: false;
  };
  // A tool that reads is an operation of its own, with what its body always carries.
  readonly reads?: Readonly<Record<string, unknown>>;
  // What a session needs to have the tool: a folder of the project, which the tool reads, the
  // list of what is still to ask, where the author has it switched on, or the kind of chat it is
  // the session of: the project's, a plan's own, or the build of a finished plan; one or several.
  readonly where?: Where | readonly Where[];
}

const TEXT: Property = { type: "string" };
const TEXTS: Property = { type: "array", items: { type: "string" } };
const FLAG: Property = { type: "boolean" };
const OF: Property = {
  type: "string",
  description:
    "The ID of the plan this call is about, or of the part where the call writes a contract.",
};
const STEP: Property = { type: "string", description: "The ID of the step." };
const KEY: Property = {
  type: "string",
  description: "A short name for this matter, unique in the talk; later calls name it by this key.",
};
const TALK_TASK: Property = { type: "string", enum: ["contract", "plan", "shape"] };
const TALK_WAYS: Property = {
  type: "array",
  description:
    "The ways to answer, 2 to 4 (a starting value, not yet measured). `text` is the answer in a few words. `means` is one sentence on what it means for the author. Give `assumed` with them.",
  minItems: 2,
  maxItems: 4,
  items: {
    type: "object",
    properties: { text: TEXT, means: TEXT },
    required: ["text", "means"],
    additionalProperties: false,
  },
};
const NEEDS: Property = {
  type: "array",
  description:
    "What this needs of other parts or steps. `on` is the ID of the part or step. `of` is one of four. contract: only what the other promises. shape: its shape of the code, to work out this one's. built: it is built before this one is built. built-first: it is built before this one can be planned at all.",
  items: {
    type: "object",
    properties: {
      on: TEXT,
      of: { type: "string", enum: ["contract", "shape", "built", "built-first"] },
    },
    required: ["on", "of"],
    additionalProperties: false,
  },
};
const LINES: Property = {
  type: "array",
  description:
    "The lines of the plan's contract this step works on. `line` is the place of the line in the contract, counted from 1. `part` is a few words naming the piece of the line, where the step does only that piece.",
  items: {
    type: "object",
    properties: { line: { type: "integer", minimum: 1 }, part: TEXT },
    required: ["line"],
    additionalProperties: false,
  },
};
const ENTRIES: Property = {
  type: "array",
  items: {
    type: "object",
    properties: { title: TEXT, text: TEXT, part: TEXT, entry: TEXT },
    required: ["title", "text"],
    additionalProperties: false,
  },
};
const WAYS: Property = {
  type: "array",
  items: {
    type: "object",
    properties: { text: TEXT, why: TEXT },
    required: ["text", "why"],
    additionalProperties: false,
  },
};
const SUGGESTS: Property = {
  type: "object",
  description: "The model and the effort you suggest for building this step, with why.",
  properties: {
    model: { type: "string", enum: ["haiku", "sonnet", "opus"] },
    effort: { type: "string", enum: ["low", "medium", "high", "xhigh", "max"] },
    why: TEXT,
  },
  required: ["why"],
  additionalProperties: false,
};
const EXTENDS: Property = {
  type: ["string", "null"],
  description:
    "The ID of the standing entry that this record says more about. A further property or ability of the same thing is more about it. Null only where the record is about a different thing.",
};
const PREFERENCE: Property = {
  type: ["string", "null"],
  description: "The ID of the working preference that shaped this call, or null where none did.",
};

function tool(
  name: string,
  description: string,
  required: Readonly<Record<string, Property>> = {},
  optional: Readonly<Record<string, Property>> = {},
  reads?: Readonly<Record<string, unknown>>,
): SessionTool {
  return {
    name,
    description,
    inputSchema: {
      type: "object",
      properties: { ...required, ...optional },
      required: Object.keys(required),
      additionalProperties: false,
    },
    ...(reads ? { reads } : {}),
  };
}

export const SESSION_TOOLS: readonly SessionTool[] = [
  { ...tool("chat-read", "Reads the whole chat so far.", {}, {}, {}), where: "project" },
  tool(
    "chat-parts",
    "Reads the parts of every roadmap. Each part comes with its ID, name, roadmap, state, planning progress, and the lines of its contract.",
    {},
    {},
    {},
  ),
  tool(
    "chat-terms",
    "Reads every current term of the project. Each term comes with its ID, word, meaning, area, source, who settled it and when, and the current records that use it.",
    {},
    {},
    {},
  ),
  tool(
    "chat-checks",
    "Reads every automatic check of this chat, each with its ID, what it looked at, and what it found. It also lists the records and the parts of the proposed roadmap that wait for the author because of a check.",
    {},
    {},
    {},
  ),
  tool(
    "spec",
    "Reads the whole specification of the project, grouped by area.",
    {},
    {},
    { area: null },
  ),
  tool(
    "search",
    "Finds records that match `query`, up to `limit` of them. Use `show` to read one whose ID you have.",
    { query: TEXT },
    { limit: { type: "integer", minimum: 1 } },
    { filters: { status: "any" } },
  ),
  tool(
    "show",
    "Reads one record with its threads. `ref` is the record's ID.",
    { ref: TEXT },
    {},
    { reasoning: true, provenance: true },
  ),
  {
    ...tool(
      "files-list",
      "Lists the files of the project's folder, or of one folder in it.",
      {},
      { under: TEXT },
      {},
    ),
    where: "folder",
  },
  {
    ...tool(
      "file-read",
      "Reads one file of the project's folder, from a line on.",
      { path: TEXT },
      { from: { type: "integer", minimum: 1 } },
      {},
    ),
    where: "folder",
  },
  {
    ...tool(
      "files-search",
      "Finds the lines of the project's files that hold a text.",
      { text: TEXT },
      { under: TEXT },
      {},
    ),
    where: "folder",
  },
  tool("say", "Your reply. Ends the turn.", { text: TEXT }, { preference: PREFERENCE }),
  tool(
    "add",
    "Adds a decision and the specification entry it creates.",
    { title: TEXT, text: TEXT, why: TEXT, area: TEXT },
    {
      quote: TEXT,
      area_intro: TEXT,
      settles: TEXTS,
      part: TEXT,
      entries: ENTRIES,
      extends: EXTENDS,
      preference: PREFERENCE,
    },
  ),
  tool(
    "replace",
    "Replaces a record of this chat with a corrected one.",
    { record: TEXT, title: TEXT, text: TEXT, why: TEXT },
    { quote: TEXT, settles: TEXTS, entries: ENTRIES, preference: PREFERENCE },
  ),
  tool(
    "merge",
    "Merges entries of this chat into one of them. That entry carries what all of them said.",
    { into: TEXT, entries: TEXTS, title: TEXT, text: TEXT, why: TEXT },
    { preference: PREFERENCE },
  ),
  tool(
    "open-point",
    "Notes one thing the chat has to settle.",
    { text: TEXT },
    {
      choices: TEXTS,
      means: TEXTS,
      recommended: TEXT,
      why: TEXT,
      several: FLAG,
      part: TEXT,
      later: FLAG,
      about: {
        type: "string",
        description:
          "The ID of what this point asks the author about. It is one of: a record of this chat that waits for them after a check; a part of the proposed roadmap that a check still finds something about; a detail question they decide.",
      },
      preference: PREFERENCE,
    },
  ),
  tool("discuss", "Puts an open point under discussion.", { point: TEXT }),
  tool("settle-point", "Settles a point that no record settles.", { point: TEXT, reason: TEXT }),
  {
    ...tool(
      "part",
      "Names one part of the project.",
      { name: TEXT, text: TEXT },
      {
        records: TEXTS,
        points: TEXTS,
        shared: TEXTS,
        mock: FLAG,
        needs: NEEDS,
        roadmap: ROADMAP,
      },
    ),
    where: "project",
  },
  ...ROUND_TOOLS,
  {
    ...tool(
      "part-edit",
      "Changes a part in place.",
      { part: TEXT },
      { name: TEXT, text: TEXT, mock: FLAG, needs: NEEDS },
    ),
    where: "project",
  },
  {
    ...tool(
      "part-move",
      "Puts a part before the part `before`, or last where `before` is left out.",
      { part: TEXT },
      { before: TEXT },
    ),
    where: "project",
  },
  {
    ...tool(
      "place",
      "Moves records and open points into `part`. Leave `part` out to move them out of every part.",
      {},
      { part: TEXT, records: TEXTS, points: TEXTS },
    ),
    where: "project",
  },
  {
    ...tool(
      "share",
      "Puts a record into a further part, while it stays in the part that holds it.",
      {
        record: TEXT,
        part: TEXT,
      },
    ),
    where: "project",
  },
  {
    ...tool(
      "withdraw-parts",
      "Takes back every part you named with `part` that the author has not yet answered.",
    ),
    where: "project",
  },
  tool(
    "todo",
    "Notes something to do that is too small for a plan.",
    { text: TEXT },
    { part: TEXT },
  ),
  tool(
    "propose",
    "Asks the author to approve one operation before it has an effect. `operation` is one of `roadmap`, `plan`, `contract`, `shape`, or `task-new`. For `roadmap`, `value` is the roadmap's ID. For `plan`, `contract`, and `shape`, `value` is the ID of the plan or part. `title` and `text` say what is proposed. `leaves` lists the records the plan leaves out. `project-rename` is not an operation of this tool: suggest a project's name with `suggest-name`.",
    {
      operation: { type: "string", enum: ["roadmap", "contract", "plan", "shape", "task-new"] },
    },
    { text: TEXT, title: TEXT, value: TEXT, leaves: TEXTS },
  ),
  tool(
    "contract",
    "Writes the contract of a part or of a subpart, in place of the one before.",
    {
      of: OF,
      lines: {
        type: "array",
        items: {
          type: "object",
          properties: { text: TEXT, from: TEXTS, was: WAS },
          required: ["text", "from"],
          additionalProperties: false,
        },
      },
    },
    {
      elsewhere: {
        type: "array",
        items: {
          type: "object",
          properties: { text: TEXT, part: TEXT },
          required: ["text", "part"],
          additionalProperties: false,
        },
      },
    },
  ),
  {
    ...tool(
      "step",
      "Adds one step to a plan. A step is built directly, or, with `sub` set to true, is a subpart.",
      { of: OF, name: TEXT, text: TEXT },
      {
        shows: TEXT,
        sub: FLAG,
        records: TEXTS,
        needs: NEEDS,
        look: FLAG,
        lines: LINES,
        suggests: SUGGESTS,
      },
    ),
    where: "plan",
  },
  {
    ...tool("talk-areas", "Sends the list of a talk's areas, in place of the one before.", {
      of: OF,
      task: TALK_TASK,
      areas: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: TEXT,
            decides: { type: "string", enum: ["author", "session"] },
            belongs: TEXTS,
          },
          required: ["name", "decides", "belongs"],
          additionalProperties: false,
        },
      },
    }),
    where: "plan",
  },
  {
    ...tool(
      "talk-settle",
      "Writes down one thing a talk settled, with what it rests on. answers, the key of a question for the author, needs answeredBy, the ID of their answer or message, and source quoting its words.",
      { of: OF, task: TALK_TASK, key: KEY, area: TEXT, thing: TEXT, text: TEXT, source: TEXT },
      { assumption: FLAG, insteadOf: TEXT, assumes: TEXT, answers: TEXT, answeredBy: TEXT },
    ),
    where: "plan",
  },
  {
    ...tool(
      "talk-ask",
      "Asks the author one thing in a talk. The talk is not blocked; you keep working. Give either `ways` with `assumed` (the index, from 0, of the way that holds until they answer), or `would` (what holds until they answer).",
      { of: OF, task: TALK_TASK, key: KEY, area: TEXT, text: TEXT },
      { would: TEXT, ways: TALK_WAYS, assumed: { type: "integer", minimum: 0, maximum: 3 } },
    ),
    where: "plan",
  },
  {
    ...tool("talk-later", "Sets something aside for a later task.", {
      of: OF,
      task: TALK_TASK,
      for: { type: "string", enum: ["plan", "shape", "build"] },
      thing: TEXT,
    }),
    where: "plan",
  },
  {
    ...tool("talk-withdraw", "Takes back settled things or questions of a talk, by their keys.", {
      of: OF,
      task: TALK_TASK,
      keys: TEXTS,
    }),
    where: "plan",
  },
  {
    ...tool(
      "talk-say",
      "States something and asks the session in the author's seat about it. That session answers in the author's place.",
      { of: OF, task: TALK_TASK, text: TEXT, toAsk: TEXTS },
      {
        raised: TEXTS,
        about: {
          type: "string",
          description: "A few words naming the matter of this exchange, for its heading.",
        },
      },
    ),
    where: "plan",
  },
  {
    ...tool(
      "talk-done",
      'Closes the current talk after its last answer. In "left", give one entry for each remaining matter, in order. Each entry has one of four forms: "matter: settled key", "matter: asked key", "matter: set aside for a later task", or "matter: dropped because of a reason".',
      { of: OF, task: TALK_TASK },
      { left: TEXTS },
    ),
    where: "plan",
  },
  {
    ...tool(
      "shape",
      "Writes the shape of the code for the steps of one plan.",
      {
        of: OF,
        files: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: TEXT,
              state: {
                type: "string",
                enum: ["new", "changed"],
                description:
                  "new where the plan creates the file, changed where it edits an existing file.",
              },
              things: {
                type: "array",
                items: {
                  type: "object",
                  properties: { name: TEXT, text: TEXT, step: TEXT, ...THING_MORE },
                  required: ["name", "text"],
                  additionalProperties: false,
                },
              },
            },
            required: ["path", "state", "things"],
            additionalProperties: false,
          },
        },
      },
      SHAPE_MORE,
    ),
    where: "plan",
  },
  {
    ...tool(
      "decide",
      "Notes one decision you made that the author could have made differently.",
      {
        of: OF,
        level: { type: "string", enum: ["contract", "plan", "shape"] },
        text: TEXT,
        why: TEXT,
      },
      { touches: TEXTS, dropped: WAYS, question: TEXT },
    ),
    where: "plan",
  },
  {
    ...tool(
      "plan-read",
      "Says what you read to work out this plan, in place of what you said before.",
      { of: OF, records: TEXTS, contracts: TEXTS, shapes: TEXTS, files: TEXTS },
    ),
    where: "plan",
  },
  {
    ...tool(
      "plan-shape",
      "Reads the plan's current shape of the code: each file with its things, their text and signatures, and the findings of the plan check with the names each lists.",
      { of: OF },
    ),
    where: "plan",
  },
  {
    ...tool(
      "step-edit",
      "Changes a step in place that the author has not yet approved.",
      { step: STEP },
      {
        name: TEXT,
        text: TEXT,
        shows: TEXT,
        records: TEXTS,
        needs: NEEDS,
        look: FLAG,
        lines: LINES,
        suggests: SUGGESTS,
      },
    ),
    where: "plan",
  },
  {
    ...tool("step-drop", "Takes back a step that the author has not yet approved.", { step: STEP }),
    where: "plan",
  },
  tool("withdraw-proposal", "Takes back a contract, plan, or shape you proposed.", {
    proposal: TEXT,
  }),
  {
    ...tool("suggest-name", "Suggests a name for the project.", { name: TEXT }, { text: TEXT }),
    where: "project",
  },
  tool("suggest-preference", "Suggests a working preference for the author to keep.", {
    text: TEXT,
  }),
  {
    ...tool(
      "to-ask",
      "Keeps your list of what is still to ask. `matters` is the list as it stands; `raised` is what this turn's answers raised.",
      { raised: TEXTS, matters: TEXTS },
    ),
    where: "list",
  },
  {
    ...tool(
      "pass-on",
      "Passes a matter that is the project's to the project's chat, whose session answers it. Planning is not blocked; you keep working.",
      { text: TEXT, needs: TEXT },
    ),
    where: "plan",
  },
  {
    ...tool(
      "pass-back",
      "Says what was done with a matter a plan's session passed on, and sends it to that plan's chat.",
      { matter: TEXT, text: TEXT },
    ),
    where: "project",
  },
  {
    ...tool(
      "term",
      "Records a word that means something particular in this project, with what it means there and what it comes from. A corrected meaning replaces the term it corrects.",
      { word: TEXT, means: TEXT },
      { from: TEXTS, area: TEXT, replaces: TEXT },
    ),
    where: "project",
  },
  ...BUILD_TOOLS,
  tool(
    "heading",
    "Puts a heading at this point in the chat. It titles the messages after it, up to the next heading.",
    { title: TEXT },
  ),
  tool("reply", "Answers in a thread on a record of this chat.", { thread: TEXT, text: TEXT }),
];
