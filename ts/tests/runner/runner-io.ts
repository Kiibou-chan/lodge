import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isFolder, resolvePath } from "#git";
import type { FolderSettings, RunnerIo } from "#runner";
import { FakeTimers } from "./fake-timers.ts";

const VERSION = "9.9.9";
export const TOKEN = `lodgem_${"c".repeat(52)}`;
export const CODE = "ABCDE-FGHJK-MNPQR-STVWX";
export const CLAUDE = "/opt/agents/bin/claude";
const made: string[] = [];
export function cleanup(): void {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
}
export function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), "lodge-runner-command-"));
  made.push(dir);
  return dir;
}
export function answer(body: unknown, status = 200, version: string | null = VERSION): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(version === null ? {} : { "Lodge-Version": version }),
    },
  });
}
export const registered = () =>
  answer({
    result: {
      machine: { id: "m-abc234", person: "ada", label: "laptop", registered: "x", revoked: null },
      token: TOKEN,
    },
  });
export interface Harness {
  readonly io: RunnerIo;
  readonly lines: string[];
  readonly requests: Request[];
  readonly config: string;
  readonly home: string;
  readonly reads: { count: number };
  readonly timers: FakeTimers;
}
// A RunnerIo whose config folder is under a fresh temporary folder.
export function harness(
  respond: (request: Request) => Response | Promise<Response> = registered,
  folderSettings: FolderSettings = async () => null,
  code: string = `${CODE}\n`,
  claude: string | null = CLAUDE,
): Harness {
  const reads = { count: 0 };
  const home = scratch();
  const config = join(home, "xdg");
  const lines: string[] = [];
  const timers = new FakeTimers();
  const requests: Request[] = [];
  const io: RunnerIo = {
    env: { XDG_CONFIG_HOME: config },
    home,
    version: VERSION,
    fetch: (async (input: Request | string | URL) => {
      const request = input instanceof Request ? input : new Request(String(input));
      requests.push(request);
      return respond(request);
    }) as typeof fetch,
    out: (line) => lines.push(`out: ${line}`),
    err: (line) => lines.push(`err: ${line}`),
    folderSettings,
    readCode: async () => {
      reads.count += 1;
      return code;
    },
    which: (name) => (name === "claude" ? claude : null),
    isFolder,
    realPath: resolvePath,
    timers,
  };
  return { io, lines, requests, config: join(config, "lodge", "runner.json"), home, reads, timers };
}
