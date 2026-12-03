// The unified diff of a step's commits, cut into one part for each file.
import type { Change } from "../../api/takeback.ts";

export interface FileDiff {
  readonly path: string;
  readonly text: string;
  readonly added: number;
  readonly removed: number;
}

const HEAD = /^diff --git a\/(.+?) b\/(.+)$/u;

function fileDiffs(diff: string): readonly FileDiff[] {
  const parts: { path: string; lines: string[] }[] = [];
  for (const line of diff.split("\n")) {
    const head = HEAD.exec(line);
    if (head) parts.push({ path: head[2] ?? "", lines: [line] });
    else parts.at(-1)?.lines.push(line);
  }
  return parts.map(({ path, lines }) => {
    const body = lines.filter((line) => !/^(\+\+\+|---) /u.test(line));
    return {
      path,
      text: lines.join("\n").trimEnd(),
      added: body.filter((line) => line.startsWith("+")).length,
      removed: body.filter((line) => line.startsWith("-")).length,
    };
  });
}

// Each file's diff over all the commits of a step, the latest commit's where a file is in several.
export const diffsOf = (changes: readonly Change[]): ReadonlyMap<string, FileDiff> =>
  new Map(changes.flatMap((change) => fileDiffs(change.diff)).map((each) => [each.path, each]));
