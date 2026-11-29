import { expect, test } from "bun:test";
import { ArtefactKind, checkTask, type GitFacts, ProjectArtefacts } from "#app";
import { rebuild } from "#store";
import { CountingIds } from "./fakes.ts";
import { AUTHOR, movesWorld } from "./moves-world.ts";

test.each([false, true])(
  "an_in_flight_check_cannot_survive_reversal_of_its_settings_later_version_%s",
  async (laterVersion) => {
    const w = await movesWorld();
    const stored = await w.workflows.current("storage", "task");
    if (!stored) throw new Error("missing workflow");
    await w.workflows.set(
      "storage",
      AUTHOR,
      "race check",
      {
        ...stored.workflow,
        steps: stored.workflow.steps.map((s) => ({
          ...s,
          movesOn: { kind: "findings", above: "minor" },
          requires: "checked",
          onPass: "done",
          checklist: [{ item: "Merged", check: "merged" }],
        })),
      },
      {},
      null,
    );
    await new ProjectArtefacts(w.artefacts, w.tasks, new CountingIds(), "storage", AUTHOR).add({
      task: "k-child0",
      name: "review.md",
      kind: ArtefactKind.REVIEW,
      mediaType: null,
      bytes: new TextEncoder().encode("No findings."),
    });
    const before = await w.settings.of("storage");
    await w.settings.set(
      "storage",
      AUTHOR,
      { ...before, repository: "/synthetic/reversed" },
      null,
      null,
    );
    const reversed = (await w.settings.of("storage")).seq;
    if (laterVersion) {
      const current = await w.settings.of("storage");
      await w.settings.set("storage", AUTHOR, { ...current, silentAfter: 45 }, null, null);
    }
    const checkedVersion = (await w.settings.of("storage")).seq;
    const facts: GitFacts = {
      async tip() {
        throw new Error("unexpected tip");
      },
      async commitOn() {
        throw new Error("unexpected commit");
      },
      async pushed() {
        throw new Error("unexpected pushed");
      },
      async merged() {
        await w.settings.set("storage", AUTHOR, before, reversed, null);
        return { outcome: "confirmed", reason: "merged in the reversed repository" };
      },
    };
    const result = await checkTask({ ...w.deps, facts }, "storage", "k-child0");
    expect(result.checks[0]?.outcome).toBe("unknown");
    expect(result.checks[0]).toMatchObject({
      settings: checkedVersion,
      withdrawn: true,
      reason: "checked against a reversed setting",
    });
    expect(await w.claims.of("storage", "k-child0")).toEqual(result.checks);
    expect(result.settled).toBe("stay");
    expect((await w.positions.of("storage", "k-child0"))?.step).toBe("build");
    const snapshot = async () => ({
      settings: await w.settings.of("storage"),
      claims: await w.claims.of("storage", "k-child0"),
      position: await w.positions.of("storage", "k-child0"),
      moves: await w.positions.moves("storage", "k-child0"),
    });
    const live = await snapshot();
    await rebuild(w.database);
    expect(await snapshot()).toEqual(live);
    const checked = result.checks[0];
    if (!checked) throw new Error("missing check");
    const retry = await w.claims.record("storage", AUTHOR, checked);
    expect(retry).toMatchObject({ outcome: "unknown", withdrawn: true });
  },
);
