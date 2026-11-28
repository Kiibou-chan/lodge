import type { SessionReport } from "#app";
import { client } from "./client.ts";
import { readSettings, repositoryRoot, serverOf } from "./settings.ts";

const TIMEOUT_MS = 2000;
const OPERATIONS: Readonly<Record<SessionReport["kind"], string>> = {
  heartbeat: "session-heartbeat",
  status: "session-status",
  usage: "session-usage",
  end: "session-end",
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

// Sends one report to the server that the event folder's .lodge.toml names, giving up after
// timeoutMs; a failure rejects, and the hook swallows it.
export function hookSender(io: {
  readonly fetch: (request: Request) => Promise<Response>;
  readonly version: string;
  readonly cwd: string | null;
  readonly timeoutMs?: number | undefined;
}): (report: SessionReport, token: string | null, cwd: string | null) => Promise<void> {
  return async (report, token, cwd) => {
    const folder = cwd ?? io.cwd;
    if (folder === null) return;
    const place = serverOf(readSettings(repositoryRoot(folder)));
    const controller = new AbortController();
    const fetch = (request: Request) =>
      io.fetch(new Request(request, { signal: controller.signal }));
    const { kind, ...body } = report;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("the server did not answer in time"));
      }, io.timeoutMs ?? TIMEOUT_MS);
    });
    try {
      await Promise.race([
        client(place, token, { fetch, version: io.version })(OPERATIONS[kind], body),
        late,
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
}
