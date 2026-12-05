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
    "Other things by name where it is unique in the shape, else path:name; <plan ID>:path:name for a thing of another plan's shape; a name from outside.",
};
const NAMED = {
  type: "array",
  items: {
    type: "object",
    properties: { name: TEXT, text: TEXT },
    required: ["name", "text"],
    additionalProperties: false,
  },
};

export const THING_MORE: Properties = {
  kind: { type: "string", enum: THING_KINDS },
  state: { type: "string", enum: THING_STATES },
  uses: REFS,
  takes: { ...REFS, description: "The data things it takes as input, named as in uses." },
  returns: { ...REFS, description: "The data things it gives back, named as in uses." },
  fields: {
    type: "array",
    description: "For a data thing: its fields.",
    items: {
      type: "object",
      properties: {
        name: TEXT,
        type: {
          type: "string",
          description:
            'In plain words: "text", "number", "yes or no", "date", a name such as "Seed", "list of Seed", "map of text to Seed", "id of Seed", each also followed by ", or none". A field type outside this stays as written; a parameter or result type outside it is refused.',
        },
        text: TEXT,
        state: { type: "string", enum: FIELD_STATES },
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
        how: { type: "string", enum: ENTRY_HOWS },
        uses: REFS,
        lines: { type: "array", items: { type: "integer" } },
      },
      required: ["name", "how", "uses"],
      additionalProperties: false,
    },
  },
};
