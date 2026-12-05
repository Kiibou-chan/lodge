import { useEffect } from "preact/hooks";
import { Link } from "wouter-preact";
import { titleOf, wantTitle } from "../state/titles.ts";
import { recordPath } from "./RecordLink.tsx";
import { taskPath } from "./taskPaths.ts";

const PART = /\bc-\d{3,}\b/gu;
const IDS = /\b[dsk]-[0-9a-z]{6}\b/gu;

// A text with each part's ID said as the part's name. An ID in brackets behind the name it
// stands for goes, since the name is there already.
export function withPartNames(text: string, parts: ReadonlyMap<string, string>): string {
  const bare = text.replace(/\s*\((c-\d{3,})\)/gu, (all, id: string, at: number) => {
    const name = parts.get(id);
    return name !== undefined && text.slice(0, at).toLowerCase().endsWith(name.toLowerCase())
      ? ""
      : all;
  });
  return bare.replace(PART, (id) => {
    const name = parts.get(id);
    return name === undefined ? id : `“${name}”`;
  });
}

interface Props {
  readonly project: string;
  readonly text: string;
  // The names of the project's parts, by their IDs.
  readonly parts: ReadonlyMap<string, string>;
}
// One line of plain text a session wrote, with each ID in it said as what it stands for: a part
// by its name, a record or a task as a link under its title.
export function Refs({ project, text, parts }: Props) {
  const named = withPartNames(text, parts);
  const ids = [...new Set(named.match(IDS) ?? [])];
  useEffect(() => {
    for (const id of ids) wantTitle(project, id);
  }, [project, ids.join()]);
  const pieces = named.split(/(\b[dsk]-[0-9a-z]{6}\b)/u);
  return (
    <>
      {pieces.map((piece, at) =>
        at % 2 === 0 ? (
          piece
        ) : (
          <Link
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one text keep their order
            key={at}
            href={piece.startsWith("k") ? taskPath(project, piece) : recordPath(project, piece)}
            class="record-link"
          >
            {titleOf(project, piece) ?? piece}
          </Link>
        ),
      )}
    </>
  );
}
