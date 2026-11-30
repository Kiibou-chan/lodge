import { storedMessage } from "../app/stored-message.ts";
export const doc = (h: string, b: string) => `---\n${h}\n---\n\n${b}\n`;
export const draft = (by = "ada") =>
  doc(
    `kind: decision\ntitle: Keep transcripts\nscope: process\ndecided_by: ${by}\nquote:\n  text: Keep them.\n  where: chat\n  when: "2026-10-29 10:00"`,
    "Transcripts are kept.\n\n## Reasoning\n\nThey help.",
  );

// A draft already held before Q1, injected below the operation that now refuses it.
export async function storedAdd(
  w: { projects: import("#app").Projects },
  drafts: readonly (readonly [string, string])[],
  attachments: readonly (readonly [string, string])[] = [],
  project = "work",
) {
  const held = await w.projects
    .storeFor(project, { kind: "agent", role: null, session: null })
    .hold({
      kind: "add",
      person: "ada",
      by: "agent",
      drafts,
      attachments,
      importing: false,
      message: "Stored draft",
    });
  return { outcome: "held for approval", held };
}

export function storedReply(
  w: { projects: import("#app").Projects },
  answer: { thread: string; text: string; by: string; where: string },
  project = "work",
) {
  return storedMessage(
    w.projects.storeFor(project, { kind: "agent", role: null, session: null }),
    answer.thread,
    answer.text,
    { person: answer.by, where: answer.where, by: "agent" },
  );
}
