// A step of how to see a result, cut into its words and the things in it that can be pressed: an
// address to open and a file of the project to show.
export type ShowsPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "address"; readonly text: string }
  | { readonly kind: "file"; readonly text: string };

const TOKEN = /(https?:\/\/[^\s)]*[^\s).,;:!?])|`([^`]+)`|([\w./-]+\.[a-z]{1,5})\b/gu;

export function showsParts(step: string, files: ReadonlySet<string>): readonly ShowsPart[] {
  const parts: ShowsPart[] = [];
  let from = 0;
  for (const match of step.matchAll(TOKEN)) {
    const [whole, address, quoted, bare] = match;
    const file = quoted ?? bare;
    const kind = address ? "address" : file && files.has(file) ? "file" : null;
    if (kind === null) continue;
    const at = match.index ?? 0;
    if (at > from) parts.push({ kind: "text", text: step.slice(from, at) });
    parts.push({ kind, text: address ?? file ?? whole });
    from = at + whole.length;
  }
  if (from < step.length) parts.push({ kind: "text", text: step.slice(from) });
  return parts;
}
