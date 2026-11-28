import { afterEach, beforeEach, type Mock, spyOn } from "bun:test";

// Kills the process group of every child a test spawned through Bun.spawn.
export function trackChildren(): void {
  let spawn: Mock<typeof Bun.spawn> | null = null;
  beforeEach(() => {
    spawn = spyOn(Bun, "spawn");
  });
  afterEach(() => {
    for (const result of spawn?.mock.results ?? [])
      if (result.type === "return") {
        try {
          process.kill(-result.value.pid, "SIGKILL");
        } catch {}
      }
    spawn?.mockRestore();
  });
}
