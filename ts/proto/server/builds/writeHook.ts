import { canWrite } from "./files.ts";

if (import.meta.main) {
  const folder = process.argv[2] ?? "";
  try {
    const input = (await Bun.stdin.json()) as { tool_input?: { file_path?: unknown } };
    if (!canWrite(folder, input.tool_input?.file_path)) throw new Error();
  } catch {
    console.error("Write and Edit change only files inside the build’s working copy.");
    process.exitCode = 2;
  }
}
