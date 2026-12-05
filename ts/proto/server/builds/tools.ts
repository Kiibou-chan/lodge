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
    "Tells lodge about one stage of your work: kind `tests` (the tests of one thing are written and fail), `thing` (the thing is written), or `step` (the step is done). lodge checks and answers with what it found.",
    {
      kind: { type: "string", enum: ["tests", "thing", "step"] },
      files: {
        ...TEXTS,
        description:
          "Paths of the files you wrote for it, relative to the root of the working copy.",
      },
    },
    {
      thing: {
        ...TEXT,
        description:
          "The name of the thing, an item of the shape of the code, that this checkpoint is about. Leave it out at the step's checkpoint.",
      },
      own: {
        type: "boolean",
        description: "True for a thing of your own that the shape of the code did not foresee.",
      },
      tests: {
        type: "array",
        description:
          "At kind `tests`: each test you wrote, by name, with the lines of the contract it covers, counted from 1. Give an empty list for a test that covers only what the step builds.",
        items: {
          type: "object",
          properties: { name: TEXT, lines: { type: "array", items: { type: "integer" } } },
          required: ["name", "lines"],
          additionalProperties: false,
        },
      },
      answers: {
        type: "array",
        description:
          "At the call after findings: for each finding, what you did, or why you left it as it is.",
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
  tool(
    "starts-with",
    "Tells lodge the command that starts the project and the address it answers on.",
    {
      command: TEXT,
      address: TEXT,
    },
  ),
  tool(
    "tests-with",
    "Tells lodge the command that runs the project's tests. lodge adds test files after it to run only those files.",
    { command: TEXT },
  ),
];
