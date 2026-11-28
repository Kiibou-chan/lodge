import type { Run, RunStep, SessionMessages, Usage, Written } from "#app";
import { oneLine, suppliedLines } from "#core";
import type { Call } from "./client.ts";
import { CliError } from "./errors.ts";
import { readExact } from "./files.ts";
import type { SessionCommand } from "./grammar-sessions.ts";
import type { ServerPlace } from "./settings.ts";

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
  const why = endReasonLine(run);
  if (why) lines.push(why);
  return lines.join("\n");
}
// Why the run ended: the agent's own words, labelled as its own, or its runner's code. The field
// is optional until runs carry it.
function endReasonLine(run: Run): string | null {
  const reason = (run as Run & { readonly endReason?: unknown }).endReason;
  if (typeof reason !== "object" || reason === null) return null;
  const { by, text, code } = reason as Record<string, unknown>;
  if (by === "agent" && typeof text === "string")
    return `the agent's own words on why it ended: ${oneLine(text)}`;
  if (by === "runner" && typeof code === "string") return `ended by its runner: ${oneLine(code)}`;
  return null;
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
function linesOf(path: string): string[] {
  return readExact(path, "not UTF-8 text")
    .split(/\r\n?|\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
function messagesText({ messages, cursor }: SessionMessages): string {
  const shown = messages.map(
    (m) =>
      `${m.thread} on ${m.about} · ${m.state} · #${m.seq} · ${oneLine(m.by)} at ${oneLine(m.when)}${m.where === null ? "" : `, ${oneLine(m.where)}`}\n${suppliedLines(
        m.text,
      )
        .map((line) => (line ? `  ${line}` : ""))
        .join("\n")}`,
  );
  return `${shown.join("\n\n") || "no new messages"}\nnext: lodge session messages --after ${cursor}`;
}
export async function runSession(
  command: SessionCommand,
  call: Call,
  out: (text: string) => void,
  local: (name: string) => string,
  env: Readonly<Record<string, string | undefined>>,
  place: ServerPlace,
): Promise<number> {
  const print = (text: string) => out(`${text}\n`);
  if (command.verb === "start") {
    const { task, agent } = command;
    const started = (await call("session-start", { task, agent })) as {
      session: Run;
      token: string;
    };
    const id = started.session.id;
    print(`started ${id} · live · ${oneLine(started.session.agent)} on ${started.session.task}`);
    print(started.token);
    print(
      `the token is shown once: set LODGE_TOKEN to it, LODGE_SESSION to ${id}, and LODGE_SERVER to ${place.url}/${place.project} in the session's environment`,
    );
    return 0;
  }
  if (command.verb === "list") {
    const runs = (await call("session-list", { task: command.task })) as Run[];
    print(runs.length ? runs.map(runLine).join("\n") : "no sessions");
    return 0;
  }
  if (command.verb === "ask") {
    const options = command.options === null ? [] : linesOf(local(command.options));
    const text = readExact(local(command.file), "not UTF-8 text");
    const written = (await call("session-ask", { by: command.by, text, options })) as Written;
    print(`asked ${written.ids.join(" ")} on ${written.about}`);
    return 0;
  }
  if (command.verb === "messages") {
    print(
      messagesText((await call("session-messages", { after: command.after })) as SessionMessages),
    );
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
