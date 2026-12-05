// The parts of the `shape` tool's input that say what each thing is and uses, the things outside
// the code, and the entries; all optional.
import { ENTRY_HOWS, FIELD_STATES, THING_KINDS, THING_STATES } from "../../shared/shapeTypes.ts";

type Properties = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const TEXT = { type: "string" };
const TYPE_WORDS =
  'A type in plain words: "text", "number", "yes or no", "date", a name such as "Seed", "list of Seed", "map of text to Seed", "id of Seed", or any of them followed by ", or none".';
const REFS = {
  type: "array",
  items: { type: "string" },
  description:
    "Other things, each by its name where the name is unique in the shape, else as path:name. Use <plan ID>:path:name for a thing of another plan's shape, and the name of an item in `outside` for something outside the code.",
};
const NAMED = {
  type: "array",
  items: {
    type: "object",
    properties: {
      name: { ...TEXT, description: "The name of the thing outside the code." },
      text: { ...TEXT, description: "What it is, in a few words." },
    },
    required: ["name", "text"],
    additionalProperties: false,
  },
};

export const THING_MORE: Properties = {
  kind: { type: "string", enum: THING_KINDS, description: "What kind of thing it is." },
  state: {
    type: "string",
    enum: THING_STATES,
    description:
      "new where this step writes it, changed where it edits an existing one, exists where it is only used.",
  },
  uses: REFS,
  takes: { ...REFS, description: "The things of kind data it takes as input, named as in `uses`." },
  returns: { ...REFS, description: "The things of kind data it gives back, named as in `uses`." },
  fields: {
    type: "array",
    description: "For a thing of kind data: its fields.",
    items: {
      type: "object",
      properties: {
        name: TEXT,
        type: {
          type: "string",
          description:
            'In plain words: "text", "number", "yes or no", "date", a name such as "Seed", "list of Seed", "map of text to Seed", "id of Seed", each also followed by ", or none". A field type outside this stays as written; a parameter or result type outside it is refused.',
        },
        text: { ...TEXT, description: "What the field holds, in a few words." },
        state: {
          type: "string",
          enum: FIELD_STATES,
          description: "How a changed data thing changes this field: new, changed, or removed.",
        },
      },
      required: ["name", "text"],
      additionalProperties: false,
    },
  },
  stored: {
    type: "string",
    description: "For a data thing that is kept: where, such as a table or a file format.",
  },
  signature: {
    type: "object",
    description:
      "Give this only for a name that another step or another plan's shape uses, takes, or returns. It states what the name promises. A name used inside one step has none.",
    properties: {
      params: {
        type: "array",
        items: {
          type: "object",
          properties: { name: TEXT, type: { type: "string", description: TYPE_WORDS } },
          required: ["name", "type"],
          additionalProperties: false,
        },
      },
      returns: { type: "string", description: `${TYPE_WORDS} Leave out where nothing comes back.` },
      fails: {
        type: "array",
        items: { type: "string" },
        description: "The names of the failures it can end with, such as NotFound.",
      },
      later: { type: "boolean", description: "True where the result arrives later than the call." },
      written: {
        type: "string",
        description:
          "The signature in the project's language, only for what params, returns, fails, and later cannot say, such as a generic bound.",
      },
    },
    required: ["params"],
    additionalProperties: false,
  },
};

export const SHAPE_MORE: Properties = {
  outside: { ...NAMED, description: "Things outside the code it uses: a database, a library." },
  entries: {
    type: "array",
    description: "Where paths through the code start.",
    items: {
      type: "object",
      properties: {
        name: TEXT,
        how: { type: "string", enum: ENTRY_HOWS, description: "How the path is started." },
        uses: REFS,
        lines: {
          type: "array",
          items: { type: "integer" },
          description: "The lines of the plan's contract the path serves, counted from 1.",
        },
      },
      required: ["name", "how", "uses"],
      additionalProperties: false,
    },
  },
};
