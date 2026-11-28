import type { SessionRef } from "./ports.ts";
export interface ServerSetup {
  readonly origin: string;
  readonly person: string;
  readonly at: string;
}
export interface Passkey {
  readonly id: string;
  readonly publicKey: string;
  readonly counter: number;
  readonly transports: readonly string[];
  readonly created: string;
}
export interface AgentToken {
  readonly id: string;
  readonly project: string;
  readonly role: string | null;
  readonly label: string;
  readonly issued: string;
  readonly revoked: string | null;
  // The session a session token belongs to; null for a project token.
  readonly session: SessionRef | null;
  // The project token that minted this session token, revoked with it; null otherwise.
  readonly mintedBy: string | null;
}
export interface Machine {
  // m- and six ID characters.
  readonly id: string;
  readonly person: string;
  readonly label: string;
  readonly registered: string;
  readonly revoked: string | null;
  // When a runner link of this machine last replaced a live one; absent until then.
  readonly linkReplaced?: string;
}
// Hex; check is the hash of the runner key, never the runner key.
export interface MachineKeys {
  readonly server: string;
  readonly check: string;
}
export interface Accounts {
  setup(): Promise<ServerSetup | null>;
  setUp(setup: ServerSetup): Promise<void>;
  issueSetupCode(hash: string, expires: string): Promise<void>;
  setupCodeValid(hash: string): Promise<boolean>;
  spendSetupCode(hash: string): Promise<boolean>;
  passkeys(): Promise<readonly Passkey[]>;
  addPasskey(passkey: Passkey): Promise<void>;
  usePasskey(id: string, counter: number): Promise<void>;
  startSession(hash: string, expires: string): Promise<void>;
  sessionExpiry(hash: string): Promise<string | null>;
  endSession(hash: string): Promise<void>;
  issueToken(token: AgentToken, hash: string): Promise<void>;
  tokenFor(hash: string): Promise<AgentToken | null>;
  revokeToken(id: string): Promise<boolean>;
  tokens(): Promise<readonly AgentToken[]>;
  issueMachineCode(hash: string, label: string, expires: string): Promise<void>;
  // Spends the newest code and adds the machine `make` builds from its label, in one
  // transaction; null when the code is wrong, superseded, spent, or expired, and a Conflict,
  // with the code kept, when the machine's ID is taken.
  spendMachineCode(
    hash: string,
    now: string,
    make: (label: string) => { readonly machine: Machine; readonly keys: MachineKeys },
  ): Promise<Machine | null>;
  // null when unknown or revoked.
  machineKeys(
    id: string,
  ): Promise<{ readonly machine: Machine; readonly keys: MachineKeys } | null>;
  revokeMachine(id: string): Promise<boolean>;
  // Writes the note that a second link replaced a live one; false when unknown or revoked.
  noteLinkReplaced(id: string): Promise<boolean>;
  // The runner handshake's secret for unknown machines, drawn by `draw` at first use and kept.
  handshakeSecret(draw: () => string): Promise<string>;
  machines(): Promise<readonly Machine[]>;
}
