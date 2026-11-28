import { expect, test } from "bun:test";
import { ArtefactKind } from "#app";

test("a_plan_is_an_artefact_kind", () => {
  expect(Object.values(ArtefactKind)).toContain("plan");
});
