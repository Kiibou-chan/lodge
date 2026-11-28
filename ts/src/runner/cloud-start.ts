import type { Refusal } from "#core";
import { agentEnv } from "./local-agent.ts";
import type { Sessions } from "./sessions.ts";
import { type DaemonDeps, spawnRefusal } from "./start.ts";

// How long a cloud start may take before it is answered `no-cloud-id`; the agent's own wait is 60 s,
// and its stop up to 10 s more.
const WAIT = 75_000;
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
): {
  readonly busy: boolean;
  run(run: CloudRun, answer: (outcome: CloudOutcome) => void): void;
  // Stops the start in flight; resolves once its process is gone.
  stop(): Promise<void>;
} {
  const { timers, log } = deps;
  const stopping = new AbortController();
  let busy = false;
  let running: Promise<void> = Promise.resolve();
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
      const call = {
        spawner: deps.spawner,
        timers,
        signal: stopping.signal,
        folder,
        executable,
        env: agentEnv(deps.env),
      };
      running = (async (): Promise<CloudOutcome> => {
        if (agent === null) return { kind: "refused", reason: "agent-off" };
        return agent.start(call, prompt);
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
    async stop() {
      stopping.abort();
      await running;
    },
  };
}
