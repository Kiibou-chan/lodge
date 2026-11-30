import type { Summary } from "../../api/records.ts";
import { sentence } from "../../parts/sentence.ts";

const KIND = { decision: "Decision", spec: "Specification entry" } as const;

// A record's kind, and its status when it no longer holds.
export function StatusMark({ record }: { readonly record: Summary }) {
  return (
    <span class="kind" data-tone={record.kind === "decision" ? "go" : "question"}>
      {KIND[record.kind]}
      {record.status !== "current" && <span class="status">{sentence(record.status)}</span>}
    </span>
  );
}
