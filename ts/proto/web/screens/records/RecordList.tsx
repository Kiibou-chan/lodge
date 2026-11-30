import type { Summary } from "../../api/records.ts";
import { RecordRow } from "./RecordRow.tsx";

interface Props {
  readonly project: string;
  readonly records: readonly Summary[];
  readonly openId: string | null;
  readonly empty: string;
  // How many further records the list leaves out.
  readonly more?: number;
}
export function RecordList({ project, records, openId, empty, more = 0 }: Props) {
  if (records.length === 0) return <p class="empty">{empty}</p>;
  return (
    <>
      <ol class="rows">
        {records.map((record) => (
          <RecordRow
            key={record.id}
            project={project}
            record={record}
            active={record.id === openId}
          />
        ))}
      </ol>
      {more > 0 && <p class="empty">{more} older ones are not listed; search finds them.</p>}
    </>
  );
}
