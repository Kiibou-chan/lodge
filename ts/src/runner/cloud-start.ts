import type { Refusal } from "#core";
import type { Sessions } from "./sessions.ts";
import { type DaemonDeps, spawnRefusal } from "./start.ts";

// How long a cloud start may take before it is answered `no-cloud-id`.
const WAIT = 70_000;
// How long a started cloud session counts toward the machine's limit; the runner never sees it end.
const HOLD = 3_600_000;

export type CloudOutcome =
  | { readonly kind: "started"; readonly cloud: string }
  | { readonly kind: "refused"; readonly reason: Refusal };
export interface CloudRun {
  readonly session: string;
  readonly folder: string;
  readonly executable: readonly string[];
  readonly prompt: string;
}

// Cloud starts, one in flight, each holding a slot of the machine's limit; outside the start chain.
export function cloudStarts(
  deps: DaemonDeps,
  sessions: Sessions,
): { readonly busy: boolean; run(run: CloudRun, answer: (outcome: CloudOutcome) => void): void } {
  const { timers, log } = deps;
  let busy = false;
  return {
    get busy() {
      return busy;
    },
    run({ session, folder, executable, prompt }, answer) {
      busy = true;
      const release = sessions.hold();
      let done = false;
      const finish = (outcome: CloudOutcome): void => {
        done = true;
        busy = false;
        if (outcome.kind === "started") timers.after(HOLD, release);
        else release();
        answer(outcome);
      };
      const cancel = timers.after(WAIT, () => {
        if (done) return;
        log(`cloud start ${session} gave no answer in ${WAIT / 1000} seconds`);
        finish({ kind: "refused", reason: "no-cloud-id" });
      });
      const agent = deps.cloud;
      void (async (): Promise<CloudOutcome> => {
        if (agent === null) return { kind: "refused", reason: "agent-off" };
        return agent.start(deps.spawner, folder, executable, prompt);
      })()
        .catch(
          (error: unknown): CloudOutcome => ({ kind: "refused", reason: spawnRefusal(error, log) }),
        )
        .then((outcome) => {
          if (done) {
            if (outcome.kind === "started")
              log(
                `cloud session ${session} started after its wait; the server was told no-cloud-id`,
              );
            return;
          }
          cancel();
          finish(outcome);
        })
        .catch((error: unknown) => {
          log(`cloud start ${session} failed: ${error instanceof Error ? error.name : "unknown"}`);
        });
    },
  };
}
