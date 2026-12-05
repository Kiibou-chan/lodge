// The tools of the coordinator of a plan's build, in the plan's build chat alone.
import type { SessionTool } from "./toolList.ts";

const TEXT = { type: "string" } as const;
const tool = (
  name: string,
  description: string,
  properties: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  optional: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {},
): SessionTool => ({
  name,
  description,
  inputSchema: {
    type: "object",
    properties: { ...properties, ...optional },
    required: Object.keys(properties),
    additionalProperties: false,
  },
  where: "build",
});
const WAYS = {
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
} as const;

export const BUILD_TOOLS: readonly SessionTool[] = [
  tool(
    "build-steps",
    "Reads the plan's steps with how each stands: how many times it has been built, the latest report, the builder's question if it asks, what it waits for, and any merge that stopped.",
    {},
  ),
  tool(
    "build-step",
    "Starts a builder on a step that is ready. Steps of one part build one after another.",
    { step: TEXT },
  ),
  tool(
    "build-answer",
    "Answers the question of a step's builder, or sends a step back with what to change, and builds the step again with your words. Recorded as your answer, not the author's. Works on a step whose builder asks, on a step that waits for a look, and on a step whose builder failed.",
    { step: TEXT, text: TEXT },
  ),
  tool(
    "build-accept",
    "Accepts a step that waits for a look, where the author lets the build run without her. Say why it is right.",
    { step: TEXT, why: TEXT },
  ),
  tool(
    "build-pass",
    "Passes a builder's question that you cannot answer to the author, with why. She answers it on the step's page.",
    { step: TEXT, text: TEXT },
  ),
  tool(
    "talk-ask",
    "Asks the author one thing in a card of this build chat, while the build goes on. Give ways and assumed, the index of the way that holds until she answers, or would, what holds until she answers.",
    { key: TEXT, area: TEXT, text: TEXT },
    { would: TEXT, ways: WAYS, assumed: { type: "integer", minimum: 0, maximum: 3 } },
  ),
];
