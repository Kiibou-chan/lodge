// Commands approved by the author run in a filesystem and network namespace.
import { sandbox } from "../sandbox.ts";
import { bunEvidence } from "./testCommand.ts";

const OUTPUT_LENGTH = 3000;
const TIMEOUT_MS = 120_000;

export interface Ran {
  readonly code: number | null;
  readonly output: string;
  readonly timedOut: boolean;
  readonly evidence?: ReturnType<ReturnType<typeof bunEvidence>["result"]>;
}

interface RunOptions {
  readonly isolate?: boolean;
  readonly files?: readonly string[];
  readonly deadline?: (expired: () => void) => () => void;
}

const spawnIn = (folder: string, argv: readonly string[], isolate = true, shareNetwork = false) => {
  const command = ["/bin/sh", "-c", 'exec "$@" 2>&1', "lodge", ...argv];
  return Bun.spawn(
    [
      "/usr/bin/setsid",
      ...(isolate
        ? sandbox(
            "/work",
            command,
            [{ from: folder, to: "/work", writable: true }],
            {},
            shareNetwork,
          )
        : command),
    ],
    {
      cwd: folder,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, NO_COLOR: "1" },
    },
  );
};

const stopGroup = (pid: number) => {
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    // The group has ended already.
  }
};

async function collect(stream: ReadableStream<Uint8Array>, line?: (text: string) => void) {
  let output = "";
  let pending = "";
  let oversized = false;
  const decode = new TextDecoder();
  const add = (text: string) => {
    output = (output + text).slice(-OUTPUT_LENGTH);
    if (!line) return;
    const pieces = text.split("\n");
    for (const [index, piece] of pieces.entries()) {
      if (!oversized && pending.length + piece.length <= 8192) pending += piece;
      else oversized = true;
      if (index === pieces.length - 1) break;
      if (!oversized) line(pending);
      pending = "";
      oversized = false;
    }
  };
  for await (const chunk of stream) add(decode.decode(chunk, { stream: true }));
  add(decode.decode());
  if (!oversized) line?.(pending);
  return output;
}

function commandDeadline(expired: () => void) {
  const timer = setTimeout(expired, TIMEOUT_MS);
  return () => clearTimeout(timer);
}

export async function runIn(
  folder: string,
  argv: readonly string[],
  options: RunOptions = {},
): Promise<Ran> {
  const child = spawnIn(folder, argv, options.isolate);
  const evidence = bunEvidence(options.files ?? []);
  let timedOut = false;
  const clearDeadline = (options.deadline ?? commandDeadline)(() => {
    timedOut = true;
    stopGroup(child.pid);
  });
  try {
    const [stdout, stderr, code] = await Promise.all([
      collect(child.stdout, evidence.line),
      collect(child.stderr),
      child.exited,
    ]);
    return {
      code: timedOut ? null : code,
      output: (stdout + stderr).slice(-OUTPUT_LENGTH),
      timedOut,
      evidence: evidence.result(),
    };
  } finally {
    clearDeadline();
  }
}

export function startIn(folder: string, argv: readonly string[], isolate = true) {
  const child = spawnIn(folder, argv, isolate, true);
  let output = "";
  const listen = async (stream: ReadableStream<Uint8Array>) => {
    const decode = new TextDecoder();
    for await (const chunk of stream)
      output = (output + decode.decode(chunk, { stream: true })).slice(-OUTPUT_LENGTH);
  };
  return {
    exited: Promise.all([child.exited, listen(child.stdout), listen(child.stderr)]).then(
      ([code]) => code,
    ),
    output: () => output,
    stop: () => stopGroup(child.pid),
  };
}
