import type { Summary } from "../../api/records.ts";

const KIND = { decision: "Decision", spec: "Entry" } as const;

// A record's kind, and its status when it no longer holds.
export function StatusMark({ record }: { readonly record: Summary }) {
  return (
    <span class="kind" data-tone={record.kind === "decision" ? "go" : "question"}>
      {KIND[record.kind]}
      {record.status !== "current" && <span class="status">{record.status}</span>}
    </span>
  );
}
