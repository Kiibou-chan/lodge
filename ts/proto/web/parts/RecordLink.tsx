import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";

const RECORD_ID = /\b[ds]-[0-9a-z]{6}\b/u;
const RECORD_IDS = new RegExp(`(${RECORD_ID.source})`, "u");

export const isRecordId = (id: string) => RECORD_ID.test(id) && id.length === 8;
export const recordPath = (project: string, id?: string) =>
  `/records/${encodeURIComponent(project)}${id ? `/${id}` : ""}`;

interface Props {
  readonly project: string;
  readonly id: string;
  readonly children?: ComponentChildren;
}
export function RecordLink({ project, id, children }: Props) {
  return (
    <Link href={recordPath(project, id)} class="record-link">
      {children ?? id}
    </Link>
  );
}

// Text in which every record ID is a link to that record.
export function Linked({ project, text }: { readonly project: string; readonly text: string }) {
  return (
    <>
      {text
        .split(RECORD_IDS)
        .map((part, at) =>
          at % 2 === 1 ? <RecordLink key={part} project={project} id={part} /> : part,
        )}
    </>
  );
}
