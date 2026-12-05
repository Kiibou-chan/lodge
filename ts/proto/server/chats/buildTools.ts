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
const STEP = { type: "string", description: "The ID of the step." } as const;
const KEY = {
  type: "string",
  description:
    "A short name for this question, unique in this chat; later calls name it by this key.",
} as const;
const WAYS = {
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
} as const;

export const BUILD_TOOLS: readonly SessionTool[] = [
  tool(
    "build-steps",
    "Reads the plan's steps. Each step comes with its state and how many times it has been built. It also has the latest report, the builder's question if it asks, what it waits for, and any merge that stopped.",
    {},
  ),
  tool(
    "build-step",
    "Starts a builder on a step that is ready. `step` is the step's ID. Steps of one part build one after another, because a part has one working copy.",
    { step: STEP },
  ),
  tool(
    "build-answer",
    "Answers the question of a step's builder, or sends a step back with what to change, and builds the step again with your words. It is recorded as your answer, not the author's. Use it on a step whose builder asks, on a step that waits for the author's look, or on a step whose builder failed.",
    { step: STEP, text: TEXT },
  ),
  tool(
    "build-accept",
    "Accepts a step that waits for the author's look, where the author lets the build run without them. `why` says why the step is right. Where the author does not let it run, the call is refused: pass the step to the author with `build-pass`.",
    { step: STEP, why: TEXT },
  ),
  tool(
    "build-pass",
    "Passes a builder's question that you cannot answer to the author. `text` says why you cannot answer it. The author answers on the step's page.",
    { step: STEP, text: TEXT },
  ),
  tool(
    "talk-ask",
    "Asks the author one thing in a card of this build chat. The build is not blocked; you keep working. Give either `ways` with `assumed` (the index, from 0, of the way that holds until they answer), or `would` (what holds until they answer).",
    { key: KEY, area: TEXT, text: TEXT },
    { would: TEXT, ways: WAYS, assumed: { type: "integer", minimum: 0, maximum: 3 } },
  ),
];
