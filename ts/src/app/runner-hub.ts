import type { AgentKind, EndReason, Refusal, Start } from "#core";

export interface OnlineMachine {
  readonly id: string;
  readonly person: string;
  readonly label: string;
  readonly live: number;
  // Kind to mode, from `hello`.
  readonly agents: Readonly<Partial<Record<AgentKind, string>>>;
}
export type StartAnswer =
  | { readonly kind: "started"; readonly mode: string; readonly cloud: string | null }
  | { readonly kind: "refused"; readonly reason: Refusal }
  | { readonly kind: "lost" };
export interface RunnerHub {
  online(person: string): readonly OnlineMachine[];
  start(machine: string, start: Start): Promise<StartAnswer>;
  // Records the machine, for the cloud `relayed` check.
  say(machine: string, session: string, upTo: number, text: string, cloud: string | null): boolean;
  stop(machine: string, session: string): boolean;
}
// What the hub reports; machine is the authenticated machine the frame came from, and for a
// cloud session's `relayed` the hub has checked it is the machine its last `say` went to.
export interface HubEvents {
  // Ends local placements missing from `live`; answers the live list for `welcome`.
  welcome(machine: string, live: readonly string[]): Promise<readonly string[]>;
  // Called once machine is welcomed, when a say to it can first be sent; it runs beside the link's
  // frame queue, so the runner's answers meanwhile are handled, and a failure is only logged.
  welcomed?(machine: string): Promise<void>;
  placedOn(machine: string, session: string): Promise<boolean>;
  // Written for a session placed on machine until its `exited`, though its run has ended.
  reply(machine: string, session: string, text: string): Promise<void>;
  relayed(machine: string, session: string, upTo: number): Promise<void>;
  // The runner did not deliver the say at `upTo`, nor any past it until that one comes again.
  declined(machine: string, session: string, upTo: number): Promise<void>;
  // reason is as the frame check let it through: an agent's text not yet cleaned, or a runner code.
  exited(
    machine: string,
    session: string,
    code: number | null,
    reason: EndReason | null,
  ): Promise<void>;
  lost(machine: string): Promise<void>;
}
