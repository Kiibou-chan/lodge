import { afterEach } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { trackChildren } from "../fixtures/children.ts";

export const FAKE_CLAUDE = [process.execPath, `${import.meta.dir}/../fixtures/fake-claude.ts`];
export const FAKE_CODEX = [process.execPath, `${import.meta.dir}/../fixtures/fake-codex.ts`];
export interface Recorded {
  readonly argv: readonly string[];
  readonly env: readonly string[];
  readonly token: boolean;
  readonly session: string | null;
  readonly pid: number;
  readonly tty: boolean;
  readonly inputs: readonly string[];
  readonly term: boolean;
  readonly grandchild: number | null;
}
// A scratch folder per test, the child-process cleanup, and the fake's record.
export function agentWorld(): {
  folder(): string;
  record(): Recorded;
  env(script?: object): Record<string, string>;
} {
  trackChildren();
  let folder: string | null = null;
  afterEach(() => {
    if (folder) rmSync(folder, { recursive: true, force: true });
    folder = null;
  });
  const here = (): string => {
    folder ??= mkdtempSync(`${tmpdir()}/lodge-runner-`);
    return folder;
  };
  return {
    folder: here,
    record: () => JSON.parse(readFileSync(`${here()}/record.json`, "utf8")) as Recorded,
    env: (script = {}) => ({
      FAKE_AGENT_RECORD: `${here()}/record.json`,
      FAKE_AGENT_SCRIPT: JSON.stringify(script),
    }),
  };
}
// A zombie counts as gone.
export function alive(pid: number): boolean {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2, stat.lastIndexOf(")") + 3) !== "Z";
  } catch {
    return false;
  }
}
