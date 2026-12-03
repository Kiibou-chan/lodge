// Commands lodge runs itself in a project's folder: the tests at a checkpoint, a result's command,
// and the project while the author looks at it. Each runs in a process group of its own, so that
// stopping it stops what it started.
const OUTPUT_LENGTH = 3000;
const TIMEOUT_MS = 120_000;

export interface Ran {
  readonly code: number | null;
  // The end of what it wrote, both streams together.
  readonly output: string;
  readonly timedOut: boolean;
}

const spawnIn = (folder: string, command: string) =>
  Bun.spawn(["setsid", "sh", "-c", `${command} 2>&1`], {
    cwd: folder,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "ignore",
  });
const stopGroup = (pid: number) => {
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    // The group has ended already.
  }
};

// Runs one command to its end, or stops it after two minutes.
export async function runIn(folder: string, command: string): Promise<Ran> {
  const child = spawnIn(folder, command);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    stopGroup(child.pid);
  }, TIMEOUT_MS);
  const output = await new Response(child.stdout).text();
  const code = await child.exited;
  clearTimeout(timer);
  return { code: timedOut ? null : code, output: output.slice(-OUTPUT_LENGTH), timedOut };
}

// Starts a command that runs until it is stopped, such as a project's server.
export function startIn(folder: string, command: string) {
  const child = spawnIn(folder, command);
  let output = "";
  void (async () => {
    for await (const chunk of child.stdout)
      output = (output + new TextDecoder().decode(chunk)).slice(-OUTPUT_LENGTH);
  })();
  return {
    exited: child.exited,
    output: () => output,
    stop: () => stopGroup(child.pid),
  };
}
