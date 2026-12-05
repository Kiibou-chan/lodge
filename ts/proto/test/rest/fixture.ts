import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatEvent, Fresh } from "../../server/chats/types.ts";

export async function temporary<T>(use: (folder: string) => Promise<T>) {
  const folder = await mkdtemp(join(tmpdir(), "lodge-garden-"));
  try {
    return await use(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

export async function withEnvironment<T>(values: Record<string, string>, use: () => Promise<T>) {
  const before = Object.keys(values).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, values);
  try {
    return await use();
  } finally {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

export async function repository<T>(
  use: (folder: string, git: (...args: string[]) => string) => Promise<T>,
) {
  return temporary(async (temp) => {
    const folder = join(temp, "garden");
    const global = join(temp, "gitconfig");
    await writeFile(global, "");
    const env = {
      PATH: process.env["PATH"],
      GIT_CONFIG_GLOBAL: global,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "core.filesRefLockTimeout",
      GIT_CONFIG_VALUE_0: "0",
    };
    const git = (...args: string[]) => {
      const last = args.at(-1);
      const input =
        args.includes("--index-info") && last?.startsWith("input:")
          ? args.pop()?.slice("input:".length)
          : undefined;
      const run = Bun.spawnSync(
        ["git", "-c", "user.name=mira", "-c", "user.email=mira@example.invalid", ...args],
        {
          cwd: args[0] === "init" ? temp : folder,
          stdin: input === undefined ? "ignore" : Buffer.from(input),
          env,
        },
      );
      if (run.exitCode !== 0) throw new Error(run.stderr.toString());
      return run.stdout.toString().trim();
    };
    git("init", "-b", "main", folder);
    return use(folder, git);
  });
}

export function event(id: string, input: Fresh, minute = 0): ChatEvent {
  return { ...input, id, at: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString() };
}
