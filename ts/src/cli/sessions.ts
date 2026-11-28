import type { Run, RunStep, Usage } from "#app";
import { oneLine } from "#core";
import type { Call } from "./client.ts";
import { CliError } from "./errors.ts";
import { readExact } from "./files.ts";
import type { SessionCommand } from "./grammar-sessions.ts";

function runLine(run: Run): string {
  const state = run.ended ? "ended" : "live";
  return `${run.id} · ${state} · ${oneLine(run.agent)} on ${run.task} · reported status: ${oneLine(run.status ?? "none")}`;
}
function usageText(usage: Usage | "unknown"): string {
  if (usage === "unknown") return "unknown";
  return Object.entries(usage)
    .map(
      ([model, c]) =>
        `${oneLine(model)} ${c.input} in, ${c.output} out, ${c.cacheRead} cache read, ${c.cacheWrite} cache write`,
    )
    .join("; ");
}
// Everything after the first line is what the session reported, and lodge checked none of it.
function shownText(run: Run): string {
  const lines = [runLine(run), `started by ${oneLine(run.by)} at ${run.started}`];
  if (run.heartbeat) lines.push(`reported heartbeat at ${run.heartbeat}`);
  if (run.steps.length)
    lines.push(
      "reported steps:",
      ...run.steps.map((s) => `  ${oneLine(s.state)} · ${oneLine(s.text)}`),
    );
  if (run.usage.length)
    lines.push(
      "reported usage:",
      ...run.usage.map(
        (u) =>
          `  ${oneLine(u.claudeSession ?? "no Claude Code session")} at ${u.at}: ${usageText(u.usage)}`,
      ),
    );
  if (run.ended) lines.push(`ended by ${oneLine(run.ended.by)} at ${run.ended.at}`);
  return lines.join("\n");
}
function stepsOf(path: string): RunStep[] {
  const steps: RunStep[] = [];
  readExact(path, "not UTF-8 text")
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .forEach((line, index) => {
      if (line.trim() === "") return;
      const space = line.indexOf(" ");
      if (space <= 0 || line.slice(space + 1).trim() === "")
        throw new CliError(
          `${path}: line ${index + 1}: a step is the state, a space, then the text`,
        );
      steps.push({ state: line.slice(0, space), text: line.slice(space + 1) });
    });
  return steps;
}
function usageOf(path: string): unknown {
  try {
    return JSON.parse(readExact(path, "not UTF-8 text"));
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw new CliError(`${path}: not JSON`);
  }
}
export async function runSession(
  command: SessionCommand,
  call: Call,
  out: (text: string) => void,
  local: (name: string) => string,
  env: Readonly<Record<string, string | undefined>>,
): Promise<number> {
  const print = (text: string) => out(`${text}\n`);
  if (command.verb === "start") {
    const { task, agent } = command;
    const started = (await call("session-start", { task, agent })) as {
      session: Run;
      token: string;
    };
    const id = started.session.id;
    print(`started ${id} · live · ${agent} on ${task}`);
    print(started.token);
    print(
      `the token is shown once: set LODGE_TOKEN to it and LODGE_SESSION to ${id} in the session's environment`,
    );
    return 0;
  }
  if (command.verb === "list") {
    const runs = (await call("session-list", { task: command.task })) as Run[];
    print(runs.length ? runs.map(runLine).join("\n") : "no sessions");
    return 0;
  }
  const session = command.session ?? (env["LODGE_SESSION"] || null);
  if (session === null) throw new CliError("name the session with --session or LODGE_SESSION");
  const reported = async (operation: string, body: Readonly<Record<string, unknown>> = {}) =>
    (await call(operation, { session, ...body })) as Run;
  switch (command.verb) {
    case "show":
      print(shownText(await reported("session-show")));
      return 0;
    case "steps":
      print(runLine(await reported("session-steps", { steps: stepsOf(local(command.file)) })));
      return 0;
    case "status":
      print(runLine(await reported("session-status", { status: command.status })));
      return 0;
    case "usage": {
      const usage = command.file === null ? "unknown" : usageOf(local(command.file));
      const body = { claudeSession: command.claudeSession, usage };
      print(runLine(await reported("session-usage", body)));
      return 0;
    }
    default:
      print(runLine(await reported(`session-${command.verb}`)));
      return 0;
  }
}
