// What one call of a session is about, for the line of a running turn that says what it does:
// the IDs of the records, parts, or rows it names, a file, a search, or the title it gives.
type Body = Readonly<Record<string, unknown>>;

// The fields that name what a call is about, the first one given counting.
const NAMES = [
  "ref",
  "part",
  "step",
  "of",
  "point",
  "path",
  "query",
  "url",
  "area",
  "title",
  "name",
];
const LISTS = ["parts", "refs", "keys"];
// Calls whose text is what they are about; the text of any other call is what it says.
const TEXT_IS_ABOUT = new Set(["open-point", "todo", "heading", "to-ask"]);

export function stepAbout(body: Body): readonly string[] {
  for (const key of LISTS) {
    const list = body[key];
    if (Array.isArray(list) && list.every((each) => typeof each === "string")) return list;
  }
  const key = NAMES.find((name) => typeof body[name] === "string" && body[name] !== "");
  if (key !== undefined) return [body[key] as string];
  const text = body["text"];
  return TEXT_IS_ABOUT.has(String(body["tool"])) && typeof text === "string" && text !== ""
    ? [text]
    : [];
}
