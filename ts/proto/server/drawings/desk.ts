// The reads that lay a project out as drawings: its records as a map, and git as lanes.
import type { ChatEvent } from "../chats/types.ts";
import { lanesOf } from "./lanes.ts";
import { recordMapOf } from "./recordMap.ts";

type Body = Readonly<Record<string, unknown>>;

export function drawingDesk(events: (project: string) => readonly ChatEvent[]) {
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): unknown {
      const project = String(body["project"]);
      if (operation === "record-map") return recordMapOf(events(project));
      if (operation === "git-lanes") return lanesOf(events(project));
      return undefined;
    },
  };
}
