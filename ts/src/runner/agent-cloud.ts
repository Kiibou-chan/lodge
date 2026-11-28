import {
  cloudFollowUpArgs,
  cloudStartArgs,
  followUpAnswered,
  isTrustQuestion,
  startIdOf,
} from "./cloud-forms.ts";
import { emptyFolder } from "./config-file.ts";
import type { Child } from "./spawn.ts";
import type { CloudAgent, CloudCall } from "./start.ts";

// How long a cloud start or a follow-up may run; the daemon's own wait for a start is longer.
const WAIT = 60_000;
// Characters of a follow-up's output kept for its answer.
const ANSWER_LIMIT = 64 * 1024;

// How watching a child ended: its output and process ended, `look` asked to stop, the wait ran
// out, or the runner is stopping. The child is stopped, and its stop awaited, in every case but
// the first.
async function watch(
  call: CloudCall,
  child: Child,
  look: (line: string) => "stop" | null,
): Promise<"ended" | "stop" | "late" | "aborted"> {
  const { promise: cut, resolve } = Promise.withResolvers<"late" | "aborted">();
  const cancel = call.timers.after(WAIT, () => resolve("late"));
  const abort = (): void => resolve("aborted");
  call.signal.addEventListener("abort", abort, { once: true });
  if (call.signal.aborted) abort();
  const read = (async () => {
    for await (const line of child.lines()) if (look(line) === "stop") return "stop" as const;
    await child.exited;
    return "ended" as const;
  })();
  const how = await Promise.race([read, cut]);
  cancel();
  call.signal.removeEventListener("abort", abort);
  if (how !== "ended") await child.stop();
  return how;
}
export const cloudAgent: CloudAgent = {
  // Never types into the terminal; the spawner closes it when the process exits.
  async start(call, prompt) {
    const argv = [...call.executable, ...cloudStartArgs(prompt)];
    const child = call.spawner.terminal(argv, call.folder, call.env);
    // Two different IDs fail closed.
    const seen: { cloud: string | null; two: boolean } = { cloud: null, two: false };
    const how = await watch(call, child, (line) => {
      const id = startIdOf(line, prompt);
      if (id !== null && seen.cloud !== null && id !== seen.cloud) seen.two = true;
      seen.cloud ??= id;
      return seen.cloud === null && isTrustQuestion(line) ? "stop" : null;
    });
    if (how === "stop") return { kind: "refused", reason: "untrusted-folder" };
    return seen.cloud === null || seen.two
      ? { kind: "refused", reason: "no-cloud-id" }
      : { kind: "started", cloud: seen.cloud };
  },
  async followUp(call, cloud, text) {
    const argv = [...call.executable, ...cloudFollowUpArgs(cloud, text)];
    emptyFolder(call.folder);
    const child = call.spawner.pipe(argv, call.folder, call.env);
    child.endInput();
    let output = "";
    const how = await watch(call, child, (line) => {
      if (output.length < ANSWER_LIMIT) output += `${line}\n`;
      return null;
    });
    return how === "ended" && followUpAnswered(output, await child.exited);
  },
};
