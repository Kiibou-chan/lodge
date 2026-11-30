import type { ChatLog } from "./log.ts";
import type { sessionTools } from "./tools.ts";
import type { Proposable } from "./types.ts";

type Tools = ReturnType<typeof sessionTools>;
type Body = Readonly<Record<string, unknown>>;
const PROPOSABLE: readonly string[] = ["project-rename", "task-new"] satisfies Proposable[];
const slug = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");

// One call of a real session in a project's chat, as it arrives over the wire: checks the
// arguments, runs the tool, and answers with what it made.
export async function sessionCall(tools: Tools, log: ChatLog, body: Body): Promise<unknown> {
  const tool = body["tool"];
  const text = (name: string) => {
    const value = body[name];
    if (typeof value !== "string" || value.trim() === "")
      throw new Error(`${String(tool)} needs "${name}" as text`);
    return value;
  };
  switch (tool) {
    case "say":
      return { id: tools.say(text("text")).id };
    case "heading":
      return { id: tools.heading(text("title")).id };
    case "open-points": {
      const points = body["points"];
      if (!Array.isArray(points)) throw new Error('open-points needs "points" as a list of texts');
      return { id: tools.openPoints(points.map(String)).id };
    }
    case "propose": {
      const operation = text("operation");
      if (!PROPOSABLE.includes(operation))
        throw new Error(`propose takes the operations ${PROPOSABLE.join(" and ")}`);
      const made = tools.propose(
        operation as Proposable,
        text("title"),
        text("text"),
        text("value"),
      );
      return { id: made.id };
    }
    case "add":
    case "replace": {
      const earlier =
        tool === "replace"
          ? log.events.find(
              (event) =>
                event.kind === "call" && event.tool === "add" && event.record === body["record"],
            )
          : undefined;
      if (tool === "replace" && (earlier?.kind !== "call" || earlier.tool !== "add"))
        throw new Error(`no record ${String(body["record"])} of this chat`);
      const replaced = earlier?.kind === "call" && earlier.tool === "add" ? earlier : null;
      const area = replaced?.area ?? text("area");
      const intro = typeof body["area_intro"] === "string" ? body["area_intro"] : `About: ${area}.`;
      const quote = body["quote"];
      const record = await tools.add({
        area: [slug(area), area, intro],
        title: text("title"),
        text: text("text"),
        why: text("why"),
        ...(typeof quote === "string" && quote !== "" ? { quote } : {}),
        ...(replaced ? { replaces: { record: replaced.record, entry: replaced.entry } } : {}),
      });
      return { record };
    }
    case "reply": {
      const thread = text("thread");
      const asked = log.events.find(
        (event) => event.kind === "call" && event.tool === "ask" && event.thread === thread,
      );
      if (asked?.kind !== "call" || asked.tool !== "ask")
        throw new Error(`no thread ${thread} on a record of this chat`);
      await tools.reply(asked.ref, thread, text("text"));
      return {};
    }
    default:
      throw new Error(`no tool "${String(tool)}"`);
  }
}
