import { Link } from "wouter-preact";
import type { Finding } from "../../api/writing.ts";

const rulePath = (id?: string) => (id ? `/settings/rules/${id}` : "/settings/rules");

// What a check found: the rule, the words it is about, what is wrong with them, and the fix asked.
export function Findings({ findings }: { readonly findings: readonly Finding[] }) {
  return (
    <ul class="findings">
      {findings.map((finding) => (
        <li key={finding.rule + finding.phrase}>
          <Link href={rulePath(finding.rule)} class="record-link">
            {finding.name}
          </Link>
          <q>{finding.phrase}</q>
          <span>
            {finding.problem} <span class="meta">{finding.fix}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
