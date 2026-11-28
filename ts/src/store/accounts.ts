import { sql, type Transaction } from "kysely";
import {
  type Accounts,
  type AgentToken,
  type Clock,
  Conflict,
  LodgeError,
  type Machine,
  type MachineKeys,
  type Passkey,
  type ServerSetup,
  stampOf,
} from "#app";
import { compareStamps, decodeUtf8, reservedPersonProblem } from "#core";
import { appendEvents, json } from "./events.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";

// A token issued inside a write that may also record other events, such as a session's start.
export async function issueTokenIn(
  tx: Transaction<Tables>,
  at: string,
  token: AgentToken,
  hash: string,
): Promise<void> {
  const { id, project, role, label, issued, revoked, session, mintedBy } = token;
  if (await tx.selectFrom("tokens").select("id").where("id", "=", id).executeTakeFirst())
    throw new Conflict(`a token already exists under ID ${id}`);
  const body = { id, project, role, label, issued, revoked, session, mintedBy, hash };
  await appendEvents(tx, "", "server", at, [
    { kind: "token-issued", body: json(body), path: null, message: null },
  ]);
}
// Revoke the token if it is live, and the live session tokens it minted; answer whether it was.
export async function revokeTokenIn(
  tx: Transaction<Tables>,
  at: string,
  id: string,
): Promise<boolean> {
  const rows = await tx.selectFrom("tokens").select("body").execute();
  const live = rows
    .map((row) => JSON.parse(decodeUtf8(row.body)) as AgentToken)
    .filter((token) => token.revoked === null);
  if (!live.some((token) => token.id === id)) return false;
  const minted = live.filter((token) => token.mintedBy === id).map((token) => token.id);
  await appendEvents(
    tx,
    "",
    "server",
    at,
    [id, ...minted].map((revoked) => ({
      kind: "token-revoked",
      body: json({ id: revoked }),
      path: null,
      message: null,
    })),
  );
  return true;
}
// Whether the token under id is live.
export async function tokenLiveIn(tx: Transaction<Tables>, id: string): Promise<boolean> {
  const row = await tx.selectFrom("tokens").select("body").where("id", "=", id).executeTakeFirst();
  return !!row && (JSON.parse(decodeUtf8(row.body)) as AgentToken).revoked === null;
}
type AccountTable =
  | "setup"
  | "setup_codes"
  | "passkeys"
  | "sessions"
  | "tokens"
  | "machine_codes"
  | "machines"
  | "server_values";
type StoredMachine = Machine & MachineKeys;
function split(stored: StoredMachine): { machine: Machine; keys: MachineKeys } {
  const { server, check, ...machine } = stored;
  return { machine, keys: { server, check } };
}
export class SqliteAccounts implements Accounts {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  private async read<T>(table: AccountTable, id: string): Promise<T | null> {
    const row = await this.database.db
      .selectFrom(table)
      .select("body")
      .where("id", "=", id)
      .executeTakeFirst();
    return row ? (JSON.parse(decodeUtf8(row.body)) as T) : null;
  }
  private async list<T>(table: AccountTable): Promise<readonly T[]> {
    const rows = await this.database.db
      .selectFrom(table)
      .select("body")
      .orderBy("seq", "asc")
      .execute();
    return rows.map((row) => JSON.parse(decodeUtf8(row.body)) as T);
  }
  private async append(tx: Transaction<Tables>, kind: string, body: unknown): Promise<void> {
    await appendEvents(tx, "", "server", stampOf(this.clock.now()), [
      { kind, body: json(body), path: null, message: null },
    ]);
  }
  private async write(kind: string, body: unknown): Promise<void> {
    await this.database.db.transaction().execute((tx) => this.append(tx, kind, body));
  }
  // A write starts the transaction before any decision is read.
  private async lock(tx: Transaction<Tables>, table: AccountTable): Promise<void> {
    await tx
      .updateTable(table)
      .set({ seq: sql.ref("seq") })
      .execute();
  }
  setup(): Promise<ServerSetup | null> {
    return this.read("setup", "server");
  }
  async setUp(setup: ServerSetup): Promise<void> {
    const reserved = reservedPersonProblem(setup.person);
    if (reserved !== null) throw new LodgeError(reserved);
    await this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "setup");
      if (await tx.selectFrom("setup").select("id").executeTakeFirst())
        throw new Conflict("the server is already set up");
      await this.append(tx, "server-set-up", setup);
    });
  }
  issueSetupCode(hash: string, expires: string): Promise<void> {
    return this.write("setup-code-issued", { hash, expires });
  }
  private async valid(tx: Transaction<Tables>, hash: string): Promise<boolean> {
    const row = await tx
      .selectFrom("setup_codes")
      .selectAll()
      .orderBy("seq", "desc")
      .limit(1)
      .executeTakeFirst();
    if (!row || row.id !== hash) return false;
    const { expires } = JSON.parse(decodeUtf8(row.body)) as { expires: string };
    return compareStamps(stampOf(this.clock.now()), expires) < 0;
  }
  async setupCodeValid(hash: string): Promise<boolean> {
    return this.database.db.transaction().execute((tx) => this.valid(tx, hash));
  }
  async spendSetupCode(hash: string): Promise<boolean> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "setup_codes");
      if (!(await this.valid(tx, hash))) return false;
      await this.append(tx, "setup-code-spent", { hash });
      return true;
    });
  }
  passkeys(): Promise<readonly Passkey[]> {
    return this.list("passkeys");
  }
  addPasskey(passkey: Passkey): Promise<void> {
    return this.write("passkey-added", passkey);
  }
  usePasskey(id: string, counter: number): Promise<void> {
    return this.write("passkey-used", { id, counter });
  }
  startSession(hash: string, expires: string): Promise<void> {
    return this.write("session-started", { hash, expires });
  }
  async sessionExpiry(hash: string): Promise<string | null> {
    return (await this.read<{ expires: string }>("sessions", hash))?.expires ?? null;
  }
  endSession(hash: string): Promise<void> {
    return this.write("session-ended", { hash });
  }
  issueToken(token: AgentToken, hash: string): Promise<void> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "tokens");
      await issueTokenIn(tx, stampOf(this.clock.now()), token, hash);
    });
  }
  private token(value: AgentToken & { hash: string }): AgentToken {
    const { hash: _hash, ...token } = value;
    return { ...token, session: token.session ?? null, mintedBy: token.mintedBy ?? null };
  }
  async tokenFor(hash: string): Promise<AgentToken | null> {
    const tokens = await this.list<AgentToken & { hash: string }>("tokens");
    const value = tokens.find((token) => token.hash === hash && token.revoked === null);
    return value ? this.token(value) : null;
  }
  async revokeToken(id: string): Promise<boolean> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "tokens");
      return revokeTokenIn(tx, stampOf(this.clock.now()), id);
    });
  }
  async tokens(): Promise<readonly AgentToken[]> {
    return (await this.list<AgentToken & { hash: string }>("tokens")).map((token) =>
      this.token(token),
    );
  }
  issueMachineCode(hash: string, label: string, expires: string): Promise<void> {
    return this.write("machine-code-issued", { hash, label, expires });
  }
  async spendMachineCode(
    hash: string,
    now: string,
    make: (label: string) => { readonly machine: Machine; readonly keys: MachineKeys },
  ): Promise<Machine | null> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "machine_codes");
      await this.lock(tx, "machines");
      const row = await tx
        .selectFrom("machine_codes")
        .selectAll()
        .orderBy("seq", "desc")
        .limit(1)
        .executeTakeFirst();
      if (!row || row.id !== hash) return null;
      const { label, expires } = JSON.parse(decodeUtf8(row.body)) as {
        label: string;
        expires: string;
      };
      if (compareStamps(now, expires) >= 0) return null;
      const { machine, keys } = make(label);
      const { id, person, registered, revoked } = machine;
      if (await tx.selectFrom("machines").select("id").where("id", "=", id).executeTakeFirst())
        throw new Conflict(`a machine already exists under ID ${id}`);
      await this.append(tx, "machine-code-spent", { hash });
      const stored: StoredMachine = {
        id,
        person,
        label: machine.label,
        registered,
        revoked,
        ...keys,
      };
      await this.append(tx, "machine-registered", stored);
      return machine;
    });
  }
  async machineKeys(
    id: string,
  ): Promise<{ readonly machine: Machine; readonly keys: MachineKeys } | null> {
    const stored = await this.read<StoredMachine>("machines", id);
    return stored === null || stored.revoked !== null ? null : split(stored);
  }
  async revokeMachine(id: string): Promise<boolean> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "machines");
      const row = await tx
        .selectFrom("machines")
        .select("body")
        .where("id", "=", id)
        .executeTakeFirst();
      if (!row || (JSON.parse(decodeUtf8(row.body)) as Machine).revoked !== null) return false;
      await this.append(tx, "machine-revoked", { id });
      return true;
    });
  }
  async noteLinkReplaced(id: string): Promise<boolean> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "machines");
      const row = await tx
        .selectFrom("machines")
        .select("body")
        .where("id", "=", id)
        .executeTakeFirst();
      if (!row || (JSON.parse(decodeUtf8(row.body)) as Machine).revoked !== null) return false;
      await this.append(tx, "machine-link-replaced", {
        machine: id,
        when: stampOf(this.clock.now()),
      });
      return true;
    });
  }
  async handshakeSecret(draw: () => string): Promise<string> {
    return this.database.db.transaction().execute(async (tx) => {
      await this.lock(tx, "server_values");
      const row = await tx
        .selectFrom("server_values")
        .select("body")
        .where("id", "=", "handshake")
        .executeTakeFirst();
      if (row) return (JSON.parse(decodeUtf8(row.body)) as { secret: string }).secret;
      const secret = draw();
      await this.append(tx, "handshake-secret-drawn", { id: "handshake", secret });
      return secret;
    });
  }
  async machines(): Promise<readonly Machine[]> {
    return (await this.list<StoredMachine>("machines")).map((stored) => split(stored).machine);
  }
}
