import type { ChatLog } from "./log.ts";
import { partOf } from "./roadmap.ts";
import type { sessionTools } from "./tools.ts";
import type { Proposable } from "./types.ts";

type Tools = ReturnType<typeof sessionTools>;
type Body = Readonly<Record<string, unknown>>;
const PROPOSABLE: readonly string[] = [
  "project-rename",
  "task-new",
  "roadmap",
] satisfies Proposable[];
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
  const texts = (name: string) => {
    const value = body[name] ?? [];
    if (!Array.isArray(value) || value.some((each) => typeof each !== "string"))
      throw new Error(`${String(tool)} takes "${name}" as a list of texts`);
    return value as string[];
  };
  // The ID of an open point of this chat, or a refusal.
  const point = (id: string) => {
    if (!log.events.some((e) => e.id === id && e.kind === "call" && e.tool === "open-point"))
      throw new Error(`no open point ${id} in this chat`);
    return id;
  };
  // The part a call names, where it names one.
  const part = () => (body["part"] == null ? undefined : partOf(log, body["part"]).id);
  // The ID of a record of this chat, or a refusal.
  const record = (id: string) => {
    if (!log.events.some((e) => e.kind === "call" && e.tool === "add" && e.record === id))
      throw new Error(`no record ${id} of this chat`);
    return id;
  };
  switch (tool) {
    case "part":
      return {
        part: tools.part({
          name: text("name"),
          text: text("text"),
          mock: body["mock"] === true,
          records: texts("records").map(record),
          points: texts("points").map(point),
        }).id,
      };
    case "todo":
      return { id: tools.todo(text("text"), part()).id };
    // A reply with no text ends the turn and puts no message.
    case "say":
      return typeof body["text"] === "string" && body["text"].trim() === ""
        ? {}
        : { id: tools.say(text("text")).id };
    case "heading":
      return { id: tools.heading(text("title")).id };
    case "open-point": {
      const choices = texts("choices");
      const recommended = body["recommended"];
      if (recommended !== undefined && !choices.includes(recommended as string))
        throw new Error('"recommended" must be one of "choices", word for word');
      return {
        point: tools.openPoint(
          text("text"),
          choices,
          recommended as string | undefined,
          body["several"] === true,
          part(),
        ).id,
      };
    }
    case "settle-point":
      return { id: tools.settlePoint(point(text("point")), text("reason")).id };
    case "propose": {
      const operation = text("operation");
      if (!PROPOSABLE.includes(operation))
        throw new Error(`propose takes the operations ${PROPOSABLE.join(", ")}`);
      // A project's first plan is the plan of a part, which the author starts on the roadmap.
      if (
        operation === "task-new" &&
        !log.events.some((e) => e.kind === "call" && e.tool === "part")
      )
        throw new Error(
          "this project has no roadmap yet: name its parts with part, and propose the roadmap",
        );
      const made = tools.propose(
        operation as Proposable,
        operation === "roadmap" ? "" : text("title"),
        text("text"),
        operation === "roadmap" ? "" : text("value"),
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
        settles: texts("settles").map(point),
        ...(part() !== undefined ? { part: part() as string } : {}),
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
