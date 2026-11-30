import { Link } from "wouter-preact";
import type { Summary } from "../../api/records.ts";
import { Age } from "../../parts/Age.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { sentence } from "../../parts/sentence.ts";
import { openFlags } from "./flags.ts";
import { StatusMark } from "./StatusMark.tsx";

interface Props {
  readonly project: string;
  readonly record: Summary;
  readonly active: boolean;
  readonly depth?: number;
  // An outline row shows only the title; a list row also who decided and when.
  readonly brief?: boolean;
}
export function RecordRow({ project, record, active, depth = 0, brief }: Props) {
  const flags = openFlags(record);
  return (
    <li>
      <Link
        href={recordPath(project, record.id)}
        class={`row${active ? " active" : ""}${record.status === "current" ? "" : " faded"}`}
        style={{ "--depth": depth }}
        data-tone={flags.length > 0 ? "held" : "question"}
        aria-current={active ? "true" : undefined}
      >
        {!brief && (
          <span class="row-top">
            <StatusMark record={record} />
            <span class="project">{record.decidedBy}</span>
            <Age at={record.date} />
          </span>
        )}
        <span class="row-line">{record.title}</span>
        {flags.length > 0 && <span class="row-meta flagged">{sentence(flags.join(" · "))}</span>}
      </Link>
    </li>
  );
}
