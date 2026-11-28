import type { OnlineMachine, RunnerHub, StartAnswer } from "#app";

interface Said {
  readonly machine: string;
  readonly session: string;
  readonly upTo: number;
  readonly text: string;
  readonly cloud: string | null;
}
// A hub whose online machines and whose answer to `say` the test sets.
export class FakeHub implements RunnerHub {
  constructor(public machines: OnlineMachine[]) {}
  accepts = true;
  readonly says: Said[] = [];
  online(who: string) {
    return this.machines.filter((m) => m.person === who);
  }
  start(): Promise<StartAnswer> {
    return Promise.resolve({ kind: "lost" });
  }
  say(machine: string, session: string, upTo: number, text: string, cloud: string | null) {
    if (!this.machines.some((m) => m.id === machine) || !this.accepts) return false;
    this.says.push({ machine, session, upTo, text, cloud });
    return true;
  }
  stop() {
    return true;
  }
}
export function machine(id: string, owner: string, cloud = false): OnlineMachine {
  return {
    id,
    person: owner,
    label: id,
    live: 0,
    agents: cloud ? { "claude-code": "default", cloud: "" } : { "claude-code": "default" },
  };
}
