// The merging agent's run: the Claude command line in a part's working copy, with the merging
// instructions, file tools only and no shell, or a command given in its place.
import type { Ran } from "../../shared/sessions.ts";
import { readStream, STREAM_ARGUMENTS } from "../chats/stream.ts";

const INSTRUCTIONS = new URL("../../MERGE-SESSION.md", import.meta.url);
// What the agent may do: read, search, and edit files. It has no shell and no call to lodge.
const TOOLS = ["Read", "Write", "Edit", "Glob", "Grep"];

// How the agent's run ended: its report, and what it cost.
export interface MergeReport {
  readonly outcome: "merged" | "cannot";
  readonly text: string;
  readonly tokens: number | null;
  readonly dollars: number | null;
}

// A report's first line says how it ended; anything but MERGED is a stop.
function reportOf(answer: string): Pick<MergeReport, "outcome" | "text"> {
  const [first = "", ...rest] = answer.trim().split("\n");
  const word = first.replace(/[^A-Za-z]/gu, "").toUpperCase();
  const text = rest.join("\n").trim() || answer.trim() || "The merging agent gave no report.";
  return { outcome: word === "MERGED" ? "merged" : "cannot", text };
}

// Runs the merging agent in `folder` on `prompt`. `standIn` is a command that takes the prompt
// as its last argument and prints the report, in place of the model.
export async function runMerge(
  folder: string,
  prompt: string,
  ran: Ran,
  standIn: readonly string[] | null,
): Promise<MergeReport> {
  if (standIn !== null) {
    const run = Bun.spawn([...standIn, prompt], { cwd: folder, stdin: "ignore", stdout: "pipe" });
    const answer = await new Response(run.stdout).text();
    await run.exited;
    return { ...reportOf(answer), tokens: null, dollars: null };
  }
  const run = Bun.spawn(
    [
      "claude",
      "--print",
      prompt,
      "--model",
      ran.model,
      ...(ran.effort === null ? [] : ["--effort", ran.effort]),
      "--system-prompt",
      await Bun.file(INSTRUCTIONS).text(),
      "--tools",
      TOOLS.join(","),
      "--allowedTools",
      TOOLS.join(" "),
      ...STREAM_ARGUMENTS,
      "--setting-sources",
      "local",
      "--strict-mcp-config",
    ],
    { cwd: folder, stdin: "ignore", stdout: "pipe", stderr: "pipe" },
  );
  let end: { answer: string; tokens: number | null; dollars: number | null } | null = null;
  await readStream(run.stdout, (said) => {
    if (said.kind === "end") end = { answer: said.answer, tokens: said.tokens, dollars: said.cost };
  });
  const code = await run.exited;
  const ended = end as { answer: string; tokens: number | null; dollars: number | null } | null;
  if (ended === null)
    return {
      outcome: "cannot",
      text: `The merging agent did not start: ${(await new Response(run.stderr).text()).trim() || `exit ${code}`}`,
      tokens: null,
      dollars: null,
    };
  return { ...reportOf(ended.answer), tokens: ended.tokens, dollars: ended.dollars };
}
