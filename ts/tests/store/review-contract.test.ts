import { describe, expect, test } from "bun:test";
import { type Actor, type Artefacts, type ArtefactUpload, agent, type TaskPlace } from "#app";
import { SqliteArtefacts } from "#store";
import { MemoryArtefacts } from "../app/artefact-fakes.ts";
import { setup } from "./support.ts";

const PLACE: TaskPlace = { step: "review", entry: 3, seq: 7 };
const READING = {
  findings: [{ severity: "minor", text: "A nit." }],
  uploader: { run: "r-1" },
} as const;
const builder: Actor = agent("builder");
const kinds: Record<string, (place: TaskPlace | null) => Promise<Artefacts>> = {
  memory: async (place) => new MemoryArtefacts(["storage"], () => place),
  sqlite: async (place) => {
    const { database, clock } = await setup();
    return new SqliteArtefacts(database, clock, place ? async () => place : null);
  },
};
function upload(extra: Partial<ArtefactUpload> = {}): ArtefactUpload {
  return {
    id: "a-000001",
    task: "k-000001",
    name: "review.md",
    kind: "review",
    mediaType: "text/markdown",
    bytes: new TextEncoder().encode("## Minor\n- A nit.\n"),
    review: READING,
    ...extra,
  };
}
for (const [name, make] of Object.entries(kinds))
  describe(name, () => {
    test("reviews_answers_every_review_version_of_one_task_in_upload_order", async () => {
      const artefacts = await make(PLACE);
      const first = await artefacts.upload("storage", builder, upload());
      await artefacts.upload(
        "storage",
        builder,
        upload({ id: "a-000002", name: "m.html", kind: "mock", review: null }),
      );
      await artefacts.upload("storage", builder, upload({ id: "a-000003", task: "k-000002" }));
      const second = await artefacts.upload(
        "storage",
        builder,
        upload({ kind: null, review: { findings: [], uploader: null } }),
      );
      const place = { step: "review", entry: 3, placeSeq: 7 };
      expect(await artefacts.reviews("storage", "k-000001")).toEqual([
        {
          artefact: first.id,
          version: 1,
          seq: first.versions[0]?.seq as number,
          ...READING,
          ...place,
        },
        {
          artefact: first.id,
          version: 2,
          seq: second.versions[1]?.seq as number,
          findings: [],
          uploader: null,
          ...place,
        },
      ] as never);
      expect(await artefacts.reviews("storage", "k-000009")).toEqual([]);
    });
    test("a_review_stored_with_no_place_has_none", async () => {
      const artefacts = await make(null);
      await artefacts.upload("storage", builder, upload());
      expect(await artefacts.reviews("storage", "k-000001")).toMatchObject([
        { step: null, entry: null, placeSeq: null },
      ]);
    });
  });
