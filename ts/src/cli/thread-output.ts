import type { Listed, ThreadShown, ThreadsWaiting } from "#app";
import { formatLevel1, oneLine, suppliedLines, type Thread, workItemKind } from "#core";
import { readLines } from "./output.ts";
export function threadHead(t: Thread, title: string | null | undefined): string {
  const n = t.messages.length,
    kind = workItemKind(t.about);
  const subject =
    kind === null ? `about ${t.about}, not found` : `a${kind === "artefact" ? "n" : ""} ${kind}`;
  return `${t.id} · ${t.state} · ${t.raises} · about ${t.about} · ${n} message${n !== 1 ? "s" : ""} · last by ${oneLine(t.messages[n - 1]?.by ?? "")}\n${oneLine(title ?? subject)}`;
}
export function threadText(shown: ThreadShown): string {
  const t = shown.thread;
  const messages = t.messages.map((message, index) => {
    const prefix = t.state === "closed" && index === t.messages.length - 1 ? "closed by " : "";
    let head = `${prefix}${oneLine(message.by)} · ${oneLine(message.when)}`;
    if (message.where !== null) head += ` · ${oneLine(message.where)}`;
    const text = suppliedLines(message.text).map((line) => (line ? `  ${line}` : ""));
    return [head, ...text].join("\n");
  });
  return [
    ...readLines(shown.read),
    `${threadHead(t, shown.about?.title ?? shown.subject)}\n\n${messages.join("\n\n")}`,
  ].join("\n");
}
export function waitingText(listed: Listed, waiting: ThreadsWaiting): string {
  const agents = waiting.forAgent.map((t) => threadHead(t, waiting.titles.get(t.about)));
  const author = [
    ...listed.items.map(formatLevel1),
    ...waiting.forAuthor.map((t) => threadHead(t, waiting.titles.get(t.about))),
  ];
  return [
    ...readLines(listed.read),
    "waiting for an agent",
    agents.join("\n\n") || "nothing",
    "",
    "waiting for the author",
    author.join("\n\n") || "nothing",
  ].join("\n");
}
