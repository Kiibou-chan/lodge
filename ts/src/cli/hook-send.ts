import { isAbsolute } from "node:path";
import type { SessionReport } from "#app";
import { client } from "./client.ts";
import { CliError } from "./errors.ts";
import {
  namedServer,
  readSettings,
  repositoryRoot,
  type ServerPlace,
  serverOf,
} from "./settings.ts";

const TIMEOUT_MS = 2000;
const LARGEST_ANSWER = 64 * 1024;
const OPERATIONS: Readonly<Record<SessionReport["kind"], string>> = {
  heartbeat: "session-heartbeat",
  status: "session-status",
  usage: "session-usage",
  end: "session-end",
  reply: "session-reply",
};
export const HOOK_EVENTS: readonly string[] = ["post-tool-use", "stop", "session-end"];
export const HOOK_SETTINGS = `${JSON.stringify(
  {
    hooks: Object.fromEntries(
      [
        ["PostToolUse", "post-tool-use"],
        ["Stop", "stop"],
        ["SessionEnd", "session-end"],
      ].map(([event, name]) => [
        event,
        [{ hooks: [{ type: "command", command: `lodge hook ${name}`, timeout: 10 }] }],
      ]),
    ),
  },
  null,
  2,
)}\n`;

// Where the hook sends: LODGE_SERVER when set, otherwise the server the .lodge.toml of the
// repository holding CLAUDE_PROJECT_DIR names. The event's own folder never decides it.
function hookPlace(env: Readonly<Record<string, string | undefined>>): ServerPlace {
  const named = env["LODGE_SERVER"];
  if (named) return namedServer(named);
  const project = env["CLAUDE_PROJECT_DIR"];
  if (!project || !isAbsolute(project))
    throw new CliError("no lodge server: LODGE_SERVER and CLAUDE_PROJECT_DIR are unset");
  return serverOf(readSettings(repositoryRoot(project)));
}
async function bounded(response: Response): Promise<Response> {
  const { status, statusText, headers } = response;
  if (Number(headers.get("Content-Length")) > LARGEST_ANSWER) {
    await response.body?.cancel();
    throw new CliError("the server's answer is too large");
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = response.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > LARGEST_ANSWER) {
      await reader.cancel();
      throw new CliError("the server's answer is too large");
    }
    chunks.push(value);
  }
  return new Response(Buffer.concat(chunks), { status, statusText, headers });
}

// Sends reports to the server hookPlace names; every send of the process shares one deadline,
// timeoutMs from the first, after which each rejects, and the hook swallows it.
export function hookSender(io: {
  readonly fetch: (request: Request) => Promise<Response>;
  readonly version: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly timeoutMs?: number | undefined;
}): (report: SessionReport, token: string | null) => Promise<void> {
  const controller = new AbortController();
  let deadline: Promise<never> | undefined;
  const late = () => {
    if (deadline) return deadline;
    deadline = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        controller.abort();
        reject(new CliError("the server did not answer in time"));
      }, io.timeoutMs ?? TIMEOUT_MS);
      timer.unref?.();
    });
    deadline.catch(() => {});
    return deadline;
  };
  const fetch = async (request: Request) =>
    bounded(await io.fetch(new Request(request, { signal: controller.signal })));
  return async (report, token) => {
    const ends = late();
    const place = hookPlace(io.env);
    const { kind, ...body } = report;
    await Promise.race([
      client(place, token, { fetch, version: io.version })(OPERATIONS[kind], body),
      ends,
    ]);
  };
}
