// The tools of the coordinator of a plan's build, in the plan's build chat alone.
import type { SessionTool } from "./toolList.ts";

const TEXT = { type: "string" } as const;
const tool = (
  name: string,
  description: string,
  properties: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
): SessionTool => ({
  name,
  description,
  inputSchema: {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  },
  where: "build",
});

export const BUILD_TOOLS: readonly SessionTool[] = [
  tool(
    "build-steps",
    "Reads the plan's steps with how each stands: its builds, the latest report, the builder's question where it asks, and what it waits for.",
    {},
  ),
  tool(
    "build-step",
    "Starts a builder on a step that is ready. Steps of one part build one after another.",
    { step: TEXT },
  ),
  tool(
    "build-answer",
    "Answers the question of a step's builder and builds the step again with your answer. Recorded as your call, not the author's.",
    { step: TEXT, text: TEXT },
  ),
  tool(
    "build-accept",
    "Accepts a step that waits for a look, where the author lets the build run without her. Say why it is right.",
    { step: TEXT, why: TEXT },
  ),
  tool(
    "build-pass",
    "Passes a builder's question that you cannot answer to the author, with why. She answers it at the step.",
    { step: TEXT, text: TEXT },
  ),
];
