// The projects lodge runs while the author looks at them: one process a project, started with the
// command a builder named, until she stops it. One that ended by itself stays with its output.
import { startIn } from "./checks/shell.ts";

interface Started {
  readonly address: string;
  readonly output: () => string;
  readonly stop: () => void;
  ended: boolean;
}

export function projectStarts() {
  const started = new Map<string, Started>();
  return {
    state(project: string) {
      const now = started.get(project);
      return now ? { address: now.address, output: now.output(), ended: now.ended } : null;
    },
    start(
      project: string,
      folder: string,
      argv: readonly string[],
      address: string,
      isolate = true,
    ) {
      if (started.get(project)?.ended === false) return;
      const process = startIn(folder, argv, isolate);
      const now: Started = { address, output: process.output, stop: process.stop, ended: false };
      started.set(project, now);
      void process.exited.then(() => {
        now.ended = true;
      });
    },
    stop(project: string) {
      started.get(project)?.stop();
      started.delete(project);
    },
  };
}
