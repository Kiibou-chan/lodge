const LONGEST = 80;

interface Entry {
  readonly id: string;
  readonly kind: string;
  readonly by: string;
  readonly text?: string;
  readonly tool?: string;
  readonly title?: string;
  readonly name?: string;
  readonly record?: string;
}
// What a term comes from: a message of the chat quoted with who said it, the record a chat entry
// added, or another entry named by what the chat calls it; anything that is no entry of the chat
// has only its ID, which its own link shows.
export interface Source {
  readonly id: string;
  readonly said?: string;
  readonly record?: { readonly id: string; readonly title: string };
  readonly name?: string;
}

function cut(text: string): string {
  if (text.length <= LONGEST) return text;
  const head = text.slice(0, LONGEST);
  const whole = text[LONGEST] === " " ? head : head.slice(0, Math.max(head.lastIndexOf(" "), 1));
  return `${whole.trimEnd()}…`;
}

const NAME_OF: Readonly<Record<string, "title" | "text" | "name">> = {
  heading: "title",
  propose: "title",
  "open-point": "text",
  todo: "text",
  part: "name",
};

function sourceOf(id: string, event: Entry | undefined): Source {
  if (event === undefined) return { id };
  if (event.kind === "message" && event.text !== undefined) {
    const who = event.by === "person" ? "You" : "The session";
    return { id, said: `${who} said: “${cut(event.text)}”` };
  }
  if (event.tool === "add" && event.record !== undefined && event.title !== undefined)
    return { id, record: { id: event.record, title: event.title } };
  const field = NAME_OF[event.tool ?? ""];
  const name = field === undefined ? undefined : event[field];
  return { id, name: name ?? "An entry of the chat" };
}

export function sourcesOf(from: readonly string[], events: readonly Entry[]): readonly Source[] {
  return from.map((id) =>
    sourceOf(
      id,
      events.find((each) => each.id === id),
    ),
  );
}
