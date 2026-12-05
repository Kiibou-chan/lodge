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
const TALK_TASK: Property = { type: "string", enum: ["contract", "plan", "shape"] };
const TALK_WAYS: Property = {
  type: "array",
  description:
    "The ways to answer, 2 to 4: text, the answer in a few words, and means, one sentence on what it means for the author. Give assumed with them.",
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
    "What this needs of other parts or rows. contract: only what the other promises. shape: its shape of the code, to work out this one's. built: it built, before this one is built. built-first: it built, before this one can be planned at all.",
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
    "The lines of the plan's contract this row works on: line, its place in the contract from 1, and part, a few words naming which part of the line where the row does only a part.",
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
  description: "The model and the effort you suggest for building this row, with why.",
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
    "What holds the standing entry this record says more about. A further property or ability of the same thing is more about it. Null only where the record is about a different thing.",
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
    "Reads the parts of every roadmap: each with its ID, name, roadmap, how it stands, how far its planning is, and the lines of its contract.",
    {},
    {},
    {},
  ),
  tool(
    "chat-terms",
    "Reads every current term of the project: each with its ID, word, meaning, area, where it comes from, who settled it and when, and which current records use it.",
    {},
    {},
    {},
  ),
  tool(
    "chat-checks",
    "Reads every automatic check of this chat with its ID: what it looked at, what it found, and which records and which parts of the proposed roadmap wait for the author because of one.",
    {},
    {},
    {},
  ),
  tool("spec", "Reads the project's specification by area.", {}, {}, { area: null }),
  tool(
    "search",
    "Finds records that match a text.",
    { query: TEXT },
    { limit: { type: "integer", minimum: 1 } },
    { filters: { status: "any" } },
  ),
  tool(
    "show",
    "Reads one record with its threads.",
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
    "Folds entries of this chat into one of them, which says from then on what they all said.",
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
          "The ID of the record of this chat that waits for the author after a check, or of the part of the proposed roadmap that a check still finds something about, or of a detail question she decides, where this point asks her about it.",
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
    ...tool("part-move", "Puts a part before another, or last.", { part: TEXT }, { before: TEXT }),
    where: "project",
  },
  {
    ...tool(
      "place",
      "Moves records and open points into a part, or out of every part.",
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
    ...tool("withdraw-parts", "Takes back the parts you named that are not yet answered."),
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
    "Asks for the author's yes before something with an effect happens.",
    {
      operation: { type: "string", enum: ["roadmap", "contract", "plan", "shape", "task-new"] },
    },
    { text: TEXT, title: TEXT, value: TEXT, leaves: TEXTS },
  ),
  tool(
    "contract",
    "Writes the contract of a part or of a subpart, in place of the one before.",
    {
      of: TEXT,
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
      "Names one row of a plan: a step that is built directly, or with sub a subpart.",
      { of: TEXT, name: TEXT, text: TEXT },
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
    ...tool("talk-areas", "Sends the map of a talk's areas, in place of the one before.", {
      of: TEXT,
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
      "Writes down one thing a talk settled, with what it rests on. answers, the key of a question for the author, needs answeredBy, the ID of her answer or message, and source quoting its words.",
      { of: TEXT, task: TALK_TASK, key: TEXT, area: TEXT, thing: TEXT, text: TEXT, source: TEXT },
      { assumption: FLAG, insteadOf: TEXT, assumes: TEXT, answers: TEXT, answeredBy: TEXT },
    ),
    where: "plan",
  },
  {
    ...tool(
      "talk-ask",
      "Asks the author one thing in a talk, which goes on meanwhile. Give ways and assumed, the index of the way you would take, or would, what holds until she answers.",
      { of: TEXT, task: TALK_TASK, key: TEXT, area: TEXT, text: TEXT },
      { would: TEXT, ways: TALK_WAYS, assumed: { type: "integer", minimum: 0, maximum: 3 } },
    ),
    where: ["plan", "build"],
  },
  {
    ...tool("talk-later", "Sets something aside for a later task.", {
      of: TEXT,
      task: TALK_TASK,
      for: { type: "string", enum: ["plan", "shape", "build"] },
      thing: TEXT,
    }),
    where: "plan",
  },
  {
    ...tool("talk-withdraw", "Takes back settled things or questions of a talk, by their keys.", {
      of: TEXT,
      task: TALK_TASK,
      keys: TEXTS,
    }),
    where: "plan",
  },
  {
    ...tool(
      "talk-say",
      "Lays something out and asks it of the session in the author's seat.",
      { of: TEXT, task: TALK_TASK, text: TEXT, toAsk: TEXTS },
      { raised: TEXTS },
    ),
    where: "plan",
  },
  {
    ...tool(
      "talk-done",
      'Closes the current talk after its last answer. In "left", give one entry per remaining matter in order, as "matter: settled key", "matter: asked key", "matter: set aside for a later task", or "matter: dropped because of a reason".',
      { of: TEXT, task: TALK_TASK },
      { left: TEXTS },
    ),
    where: "plan",
  },
  {
    ...tool(
      "shape",
      "Writes the shape of the code for the steps of one plan.",
      {
        of: TEXT,
        files: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: TEXT,
              state: { type: "string", enum: ["new", "changed"] },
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
        of: TEXT,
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
      { of: TEXT, records: TEXTS, contracts: TEXTS, shapes: TEXTS, files: TEXTS },
    ),
    where: "plan",
  },
  {
    ...tool(
      "step-edit",
      "Changes a step in place that has no go yet.",
      { step: TEXT },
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
  { ...tool("step-drop", "Takes back a step that has no go yet.", { step: TEXT }), where: "plan" },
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
      "Keeps your list of what is still to ask, with what this turn's answers brought up.",
      { raised: TEXTS, matters: TEXTS },
    ),
    where: "list",
  },
  {
    ...tool(
      "pass-on",
      "Passes a matter that is the project's to the project's chat, whose session answers it; the planning goes on meanwhile.",
      { text: TEXT, needs: TEXT },
    ),
    where: "plan",
  },
  {
    ...tool(
      "pass-back",
      "Says what became of a matter a plan's session passed on, to that plan's chat.",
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
  tool("heading", "Heads the stretch of the chat that follows it.", { title: TEXT }),
  tool("reply", "Answers in a thread on a record of this chat.", { thread: TEXT, text: TEXT }),
];
