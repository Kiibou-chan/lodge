// The parts of the `shape` tool's input that say what each thing is and uses, the things outside
// the code, and the entries; all optional.
import { ENTRY_HOWS, FIELD_STATES, THING_KINDS, THING_STATES } from "../../shared/shapeTypes.ts";

type Properties = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const TEXT = { type: "string" };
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
            'In plain words, such as "number", "date, or none", "Seed", "list of Seed", or "id of Seed".',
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
