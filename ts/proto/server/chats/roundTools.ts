// The tools of the project's session for a further roadmap and for a built part's next round,
// and the arguments the older tools take for them.
import type { SessionTool } from "./toolList.ts";

const TEXT = { type: "string" } as const;
const object = (
  properties: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  required: readonly string[],
) => ({ type: "object", properties, required, additionalProperties: false }) as const;

// The roadmap a part is a stage of, or a roadmap proposal asks the author to approve.
export const ROADMAP = {
  type: "string",
  description:
    "The ID of the roadmap, as roadmap-new answered with it; leave it out for the roadmap of the features.",
} as const;
// In a later round of a part, the line of the built contract that a line changes.
export const WAS = {
  type: "integer",
  minimum: 1,
  description:
    "In a later round of a part: the place, from 1, of the line of the built contract that this line changes. Leave it out for a line that is new or unchanged.",
} as const;

export const ROUND_TOOLS: readonly SessionTool[] = [
  {
    name: "roadmap-new",
    description:
      "Names a further roadmap beside the features: a rework of the code as it is. Answers with its ID.",
    inputSchema: object({ type: { type: "string", enum: ["rework"] }, name: TEXT, text: TEXT }, [
      "type",
      "name",
      "text",
    ]),
    where: "project",
  },
  {
    name: "part-again",
    description:
      "Takes a built part up again. A new round of its contract, plan, and shape of the code starts, and building starts from what is built. `text` is what the new round is for.",
    inputSchema: object({ part: TEXT, text: TEXT }, ["part", "text"]),
    where: "project",
  },
];
