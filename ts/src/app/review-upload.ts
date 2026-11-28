import { decodeUtf8, type Finding, parseFindings, type WorkflowProblem } from "#core";
import { LodgeError } from "./errors.ts";
import type { Actor } from "./ports.ts";
import type { Positions } from "./workflow-ports.ts";

// A person, or the run whose session token uploaded; null for a project token.
type ReviewUploader = { readonly person: string } | { readonly run: string } | null;
// What lodge read from a review when it was uploaded, and where the task stood then.
export interface ReviewFacts {
  readonly findings: readonly Finding[];
  readonly uploader: ReviewUploader;
  readonly step: string | null;
  readonly entry: number | null;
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
}
function uploaderOf(actor: Actor): ReviewUploader {
  if (actor.kind === "person") return { person: actor.name };
  return actor.session === null ? null : { run: actor.session.id };
}
// The findings, uploader, and task position of a review upload; refused when the findings do not read.
export async function reviewFacts(
  bytes: Uint8Array,
  actor: Actor,
  positions: Pick<Positions, "of"> | null,
  project: string,
  task: string,
): Promise<ReviewFacts> {
  const parsed = parseFindings(decodeUtf8(bytes));
  const problems = (parsed as readonly (Finding | WorkflowProblem)[]).filter(
    (p): p is WorkflowProblem => "message" in p,
  );
  if (problems.length > 0)
    throw new LodgeError(
      [
        "the review was not stored, since its findings do not read:",
        ...problems.map((p) => p.message),
      ].join("\n"),
    );
  const position = positions ? await positions.of(project, task) : null;
  return {
    findings: parsed as readonly Finding[],
    uploader: uploaderOf(actor),
    step: position?.step ?? null,
    entry: position?.entry ?? null,
  };
}
