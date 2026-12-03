import type { About } from "../../../shared/planCheck.ts";
import { count } from "../../parts/count.ts";

// One thing the plan check found, shown in full in the box at the top of a plan's page.
export interface Checked {
  readonly about: About;
  readonly text: string;
}

// The address of a file's block in the list of the shape of one plan.
export const fileAnchor = (of: string, path: string) => `shape-${of}-file-${path}`;

// Where the plan check's findings about a name or a file of the shape stand: by the file's path,
// and by its path and the name's.
export function checkedNames(found: readonly Checked[]): ReadonlyMap<string, readonly string[]> {
  const by = new Map<string, string[]>();
  for (const { about, text } of found) {
    const key =
      about.kind === "name"
        ? `${about.path}|${about.name}`
        : about.kind === "file"
          ? about.path
          : null;
    if (key !== null) by.set(key, [...(by.get(key) ?? []), text]);
  }
  return by;
}

// A mark beside a thing the plan check found something about, which leads to the check's box at
// the top of the page and says what was found when pointed at; nothing where it found nothing.
export function CheckMark({ texts }: { readonly texts: readonly string[] | undefined }) {
  if (!texts || texts.length === 0) return null;
  return (
    <a class="check-mark" href="#plan-check" title={texts.join("\n")}>
      Plan check: {count(texts.length, "finding")}
    </a>
  );
}
