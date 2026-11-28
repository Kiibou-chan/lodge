import { oneLine, type Refusal, type Start } from "#core";

// Each line is built field by field from checked IDs and names, never from a brief or a token.
function facts(start: Start): string {
  return `task ${start.task} project ${start.project} agent ${start.agent} mode ${start.mode || "none"}`;
}
function chain(start: Start): string {
  return `starter ${start.starter} root ${start.root} depth ${start.depth}`;
}
export function startLine(start: Start, folder: string): string {
  return `start ${start.session} ${facts(start)} folder ${oneLine(folder)} ${chain(start)}`;
}
export function refusalLine(session: string, reason: Refusal, start: Start | null): string {
  const line = `refused ${session} reason ${reason}`;
  return start === null ? line : `${line} ${facts(start)} ${chain(start)}`;
}
// The agent's reason is its own standard error, cleaned and bounded by `failureText`, and quoted.
export function endLine(
  session: string,
  task: string,
  code: number | null,
  reason: string | null = null,
): string {
  const line = `end ${session} task ${task} exit ${code ?? "signal"}`;
  return reason === null ? line : `${line}, the agent's standard error: ${JSON.stringify(reason)}`;
}
