import { expect, test } from "bun:test";
import { handler } from "#api";
import { Conflict, LodgeError } from "#app";
import { movesApi } from "./moves-world.ts";

const text = "kind: task\nsteps:\n  - name: other\n    acts: owner\n    moves_on: go\n";
for (const boundary of ["direct", "held"] as const) {
  for (const problem of [null, "conflict", "failed"] as const) {
    test(`workflow_map_${boundary}_settles_parent_${problem ?? "successfully"}`, async () => {
      const w = await movesApi();
      const p = w.workflow.positions;
      let attempts = 0;
      const positions = {
        of: p.of.bind(p),
        all: p.all.bind(p),
        moves: p.moves.bind(p),
        restore: p.restore.bind(p),
        move: async (...args: Parameters<typeof p.move>) => {
          if (args[2].task === "k-parent") {
            attempts++;
            if (problem)
              throw problem === "conflict"
                ? new Conflict("parent moved")
                : new LodgeError("parent refused");
          }
          return p.move(...args);
        },
      };
      const fetch = handler({ ...w.options, workflow: { ...w.workflow, positions } });
      const payload = { text, map: { finish: "done" } };
      let answer: Awaited<ReturnType<typeof w.call>>;
      if (boundary === "direct") answer = await w.call("workflow-set", payload, true, fetch);
      else {
        const relay = await w.call(
          "relay",
          {
            act: "workflow-change",
            person: "ada",
            task: null,
            words: "Map finish to done",
            where: "chat",
            payload,
          },
          false,
          fetch,
        );
        expect(relay).toMatchObject({ result: { state: "open", problems: [] } });
        expect((await p.of("work", "k-ch1d00"))?.step).toBe("finish");
        answer = await w.call("approve", { seq: relay.result.seq }, true, fetch);
        expect(answer).toMatchObject({ result: { kind: "act", state: "approved" } });
      }
      expect(answer.error).toBeUndefined();
      expect(answer.result.settled).toBe(problem ?? undefined);
      expect((await p.of("work", "k-ch1d00"))?.step).toBe("done");
      expect((await p.of("work", "k-parent"))?.step).toBe(problem ? "children" : "sign");
      expect(attempts).toBe(problem === "conflict" ? 2 : 1);
    });
  }
}
