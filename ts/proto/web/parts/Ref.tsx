import { Bot, FileText, type LucideIcon, MessageCircle, Scale, SquareCheck } from "lucide-preact";
import { useEffect } from "preact/hooks";
import { Link } from "wouter-preact";
import { titleOf, wantTitle } from "../state/titles.ts";
import { recordPath } from "./RecordLink.tsx";
import { sessionPath } from "./sessionPaths.ts";
import { taskPath } from "./taskPaths.ts";

interface Kind {
  readonly name: string;
  readonly icon: LucideIcon;
  // The address of the thing with this ID, or null while it has no page.
  readonly path: ((project: string, id: string) => string) | null;
}
// What an ID names, by the letter it starts with.
const KINDS: Readonly<Record<string, Kind>> = {
  d: { name: "Decision", icon: Scale, path: recordPath },
  s: { name: "Specification entry", icon: FileText, path: recordPath },
  k: { name: "Task", icon: SquareCheck, path: taskPath },
  q: { name: "Thread", icon: MessageCircle, path: null },
  r: { name: "Session", icon: Bot, path: sessionPath },
};
const kindOf = (id: string) => (id[1] === "-" ? KINDS[id[0] ?? ""] : undefined);

interface Props {
  readonly project: string;
  readonly id: string;
  // The title of what the ID names, where the caller has it; otherwise it is read.
  readonly title?: string | undefined;
  // Shows the ID itself, on the page of the thing it names.
  readonly own?: boolean;
  // Drawn without a link, for use inside something that is a link already.
  readonly plain?: boolean | undefined;
}
// A reference to a record, task, thread, or session: a chip with the icon of its kind and its
// title in place of the ID (the name of its kind until a title arrives), linking to the thing where
// it has a page. The ID is in the tooltip.
export function Ref({ project, id, title, own, plain }: Props) {
  const kind = kindOf(id);
  const reads = !own && title === undefined;
  useEffect(() => {
    if (reads) wantTitle(project, id);
  }, [reads, project, id]);
  const known = own ? null : (title ?? titleOf(project, id));
  const inner = (
    <>
      {kind && <kind.icon size={12} aria-hidden="true" />}
      <span class="ref-text">{known ?? (own ? id : (kind?.name ?? id))}</span>
    </>
  );
  const look = `ref${known === null ? "" : " titled"}`;
  const tip = kind ? `${kind.name} ${id}` : id;
  if (!kind?.path || plain)
    return (
      <span class={look} title={tip}>
        {inner}
      </span>
    );
  return (
    <Link href={kind.path(project, id)} class={look} title={tip}>
      {inner}
    </Link>
  );
}

const IDS = /\b([dsk]-[0-9a-z]{6})\b/u;

// Text in which every record or task ID is replaced by its chip.
export function Linked({
  project,
  text,
  plain,
}: Pick<Props, "project" | "plain"> & { readonly text: string }) {
  return (
    <>
      {text
        .split(IDS)
        .map((part, at) =>
          at % 2 === 1 ? (
            <Ref key={`${at}${part}`} project={project} id={part} plain={plain} />
          ) : (
            part
          ),
        )}
    </>
  );
}
