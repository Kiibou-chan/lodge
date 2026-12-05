import { normalize } from "node:path";
import { readWorktreeFile } from "../files.ts";

export async function testPaths(folder: string, paths: readonly string[]) {
  const clean = new Set<string>();
  for (const path of paths) {
    const hasControls = [...path].some((char) => char < " " || char === "\u007f");
    if (hasControls || (await readWorktreeFile(folder, path, 0)) === null) return null;
    clean.add(normalize(path));
  }
  return [...clean];
}

export function bunEvidence(files: readonly string[]) {
  const headings = new Map(files.map((file) => [`${file}:`, file]));
  const ran = new Set<string>();
  let file: string | undefined;
  let banner = false;
  let summary = false;
  let errors = false;
  let failure = false;
  let failedCount = false;
  return {
    line(raw: string) {
      const line = raw.trimEnd();
      if (line.endsWith(":")) file = headings.get(line);
      if (file !== undefined && /^\((pass|fail)\) /u.test(line)) ran.add(file);
      if (/^bun test v\d/u.test(line)) banner = true;
      if (/^\(fail\) /u.test(line)) failure = true;
      if (/^\s*[1-9]\d* fail$/u.test(line)) failedCount = true;
      if (/^\s*[1-9]\d* errors?$/u.test(line) || line.includes("# Unhandled error between tests"))
        errors = true;
      const count = /^Ran (\d+) tests? across (\d+) files?\./u.exec(line);
      if (count) summary = Number(count[1]) >= files.length && Number(count[2]) === files.length;
    },
    result: () => ({
      ranFiles: banner && summary && ran.size === files.length && !errors,
      failed: failure && failedCount,
    }),
  };
}

export function evidenceFrom(output: string, files: readonly string[]) {
  const evidence = bunEvidence(files);
  for (const line of output.split("\n")) evidence.line(line);
  return evidence.result();
}

export const bunRanFiles = (output: string, files: readonly string[]) =>
  evidenceFrom(output, files).ranFiles;

export const bunReportedFailure = (output: string) => evidenceFrom(output, []).failed;
