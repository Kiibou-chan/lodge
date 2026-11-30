import type { Seeder } from "../seed/agent.ts";
import { area, decision, entry } from "../seed/drafts.ts";

const AREA = { name: "chat", title: "From the chat" };
const TITLE_LENGTH = 70;
const hasArea = new Set<string>();

type Note =
  | { readonly kind: "written"; readonly record: string; readonly area: string }
  | { readonly kind: "failed"; readonly why: string };

const firstSentence = (text: string) =>
  (text.split(/(?<=[.!?])\s+/u)[0] ?? text).replaceAll("\n", " ").trim();

// Writes the first sentence of the person's message down as a decision in her words with the
// entry it creates, and confirms it as hers.
export async function writeDown(s: Seeder, text: string): Promise<Note> {
  const said = firstSentence(text);
  const title = said.replace(/[.!?]+$/u, "").slice(0, TITLE_LENGTH);
  try {
    const id = await s.mint();
    const first = !hasArea.has(s.project);
    const record = await s.add(
      decision(
        {
          title,
          changes: [{ entry: id, action: "create" }],
          quote: {
            text: said,
            where: "project chat",
            when: new Date().toISOString().slice(0, 16).replace("T", " "),
          },
        },
        said,
        "She said it in the project chat.",
      ),
      entry(id, AREA.name, title, said),
      ...(first
        ? [area(AREA.name, AREA.title, "What the project chat wrote down in her words.", [id])]
        : []),
    );
    hasArea.add(s.project);
    await s.confirm(record, said);
    return { kind: "written", record, area: AREA.title };
  } catch (error) {
    return { kind: "failed", why: error instanceof Error ? error.message : String(error) };
  }
}
