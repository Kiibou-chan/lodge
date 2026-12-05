import { describe, expect, test } from "bun:test";
import { reworkGoing, roadmapState, roadmapsOf } from "../../shared/roadmaps.ts";
import { listedCall } from "./fixtures.ts";

describe("project roadmaps", () => {
  test("a rework holds the features until every active stage is built", () => {
    const details = [
      { id: "rework", tool: "roadmap-new", name: "Sort the shelf", text: "Group the seeds." },
      { id: "labels", tool: "part", roadmap: "rework" },
      { id: "sort", tool: "part", roadmap: "rework" },
      { id: "approve", tool: "propose", operation: "roadmap", value: "rework" },
    ];
    const call = (details: { id: string; tool: string }) => listedCall(details.id, details);
    const draft = details.map(call);
    const built = (id: string) => id === "labels";
    expect(roadmapState(roadmapsOf(draft), built, "rework")).toBe("draft");
    const answer = { id: "yes", tool: "answer", proposal: "approve", accept: true };
    const accepted = [...draft, call(answer)];
    expect(reworkGoing(roadmapsOf(accepted), built)?.id).toBe("rework");
    const drop = { id: "drop", tool: "part-set", part: "sort", state: "dropped" };
    expect(reworkGoing(roadmapsOf([...accepted, call(drop)]), built)).toBeNull();
  });
});
