// The calls a builder has beside its file tools and shell, as its command line lists them. What
// each one is for is said in the builder's instructions; a line here is a reminder.
import type { SessionTool } from "../chats/toolList.ts";

type Property = Readonly<Record<string, unknown>>;
const TEXT: Property = { type: "string" };
const TEXTS: Property = { type: "array", items: TEXT };

function tool(
  name: string,
  description: string,
  required: Readonly<Record<string, Property>>,
  optional: Readonly<Record<string, Property>> = {},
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
  };
}

export const BUILDER_TOOLS: readonly SessionTool[] = [
  tool(
    "checkpoint",
    "Tells lodge that the tests of one thing are written and fail (tests), that the thing is written (thing), or that the step is done (step). lodge checks, and answers with what it found.",
    {
      kind: { type: "string", enum: ["tests", "thing", "step"] },
      files: { ...TEXTS, description: "The files written for it, from the folder." },
    },
    {
      thing: {
        ...TEXT,
        description:
          "The name of the thing of the shape of the code; absent at the step's checkpoint.",
      },
      own: {
        type: "boolean",
        description: "True for a thing of your own that the shape of the code did not foresee.",
      },
      tests: {
        type: "array",
        description:
          "At kind tests: each test you wrote by its name, with the lines of the contract it stands for, counted from 1; none where it stands for what the step builds only.",
        items: {
          type: "object",
          properties: { name: TEXT, lines: { type: "array", items: { type: "integer" } } },
          required: ["name", "lines"],
          additionalProperties: false,
        },
      },
      answers: {
        type: "array",
        description: "At the call after findings: what you did about each, or why it stands.",
        items: {
          type: "object",
          properties: { finding: TEXT, text: TEXT },
          required: ["finding", "text"],
          additionalProperties: false,
        },
      },
    },
  ),
  tool(
    "choice",
    "Notes a choice you made that the author might have made differently, with the ways you dropped.",
    {
      text: TEXT,
      why: TEXT,
      dropped: {
        type: "array",
        items: {
          type: "object",
          properties: { text: TEXT, why: TEXT },
          required: ["text", "why"],
          additionalProperties: false,
        },
      },
    },
    { area: { ...TEXT, description: "What the choice is about, in two or three words." } },
  ),
  tool("result", "Says what exists now and how to see it, before the step's checkpoint.", {
    text: TEXT,
    shows: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["tests", "command", "look"] },
        command: TEXT,
        steps: TEXTS,
      },
      required: ["kind"],
      additionalProperties: false,
    },
    unchecked: { ...TEXTS, description: "What nobody has run or checked yet." },
  }),
  tool("starts-with", "How the project is started, and the address it answers on.", {
    command: TEXT,
    address: TEXT,
  }),
  tool(
    "tests-with",
    "The command that runs the project's tests; lodge adds test files after it to run only those.",
    { command: TEXT },
  ),
];
