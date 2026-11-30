import {
  decodeUtf8,
  type Finding,
  parseFindings,
  REVIEW_LIMITS,
  type WorkflowProblem,
} from "#core";
import { LodgeError } from "./errors.ts";
import type { Actor } from "./ports.ts";

// A person, or the run whose session token uploaded to its own task; null otherwise.
type ReviewUploader = { readonly person: string } | { readonly run: string } | null;
// What lodge read from a review when it was uploaded.
export interface ReviewReading {
  readonly findings: readonly Finding[];
  readonly uploader: ReviewUploader;
}
// Where a task stood when a review was written to it: its step, entry, and the seq of the event
// that put it there.
export interface TaskPlace {
  readonly step: string;
  readonly entry: number;
  readonly seq: number;
}
// A review version as stored; findings null for one uploaded before lodge read findings.
export interface StoredReview {
  readonly artefact: string;
  readonly version: number;
  readonly seq: number;
  readonly findings: readonly Finding[] | null;
  readonly uploader: ReviewUploader;
  readonly step: string | null;
  readonly entry: number | null;
  readonly placeSeq: number | null;
}
const FORM =
  "a review lists each finding as a line starting - or a ### heading under ## Blocking, ## Important, or ## Minor, or says No findings.";
function uploaderOf(actor: Actor, task: string): ReviewUploader {
  if (actor.kind === "person") return { person: actor.name };
  return actor.session?.task === task ? { run: actor.session.id } : null;
}
// The findings and uploader of a review upload; refused when the findings do not read.
export function readReview(bytes: Uint8Array, actor: Actor, task: string): ReviewReading {
  if (bytes.length > REVIEW_LIMITS.bytes)
    throw new LodgeError(
      `the review was not stored, since it is ${bytes.length} bytes; a review is at most ${REVIEW_LIMITS.bytes} bytes`,
    );
  const parsed = parseFindings(decodeUtf8(bytes));
  const problems = (parsed as readonly (Finding | WorkflowProblem)[]).filter(
    (p): p is WorkflowProblem => "message" in p,
  );
  const listed = problems.slice(0, REVIEW_LIMITS.problems).map((p) => p.message);
  const more = problems.length - listed.length;
  if (problems.length > 0)
    throw new LodgeError(
      [
        `the review was not stored, since its findings do not read; ${FORM}`,
        ...listed,
        ...(more > 0 ? [`and ${more} more`] : []),
      ].join("\n"),
    );
  return { findings: parsed as readonly Finding[], uploader: uploaderOf(actor, task) };
}
// lodge's reading of a review, a line for the count and one per finding.
export function readingLines(findings: readonly Finding[]): string[] {
  if (findings.length === 0) return ["lodge read no findings: the review says No findings."];
  const count = (severity: string) => findings.filter((f) => f.severity === severity).length;
  return [
    `lodge read ${findings.length} finding${findings.length === 1 ? "" : "s"}: ${count("blocking")} blocking, ${count("important")} important, ${count("minor")} minor`,
    ...findings.map((f) => `${f.severity}: ${f.text}`),
  ];
}
