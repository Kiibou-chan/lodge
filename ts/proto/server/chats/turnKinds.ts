import { ARRIVES } from "../../shared/passCalls.ts";
import type { ChatEvent } from "./types.ts";

// What the author says and does to a builder is the builder's, and no turn is handed it: the
// session would take her words to a builder as said to itself.
const TO_BUILDER: readonly string[] = ["build-back", "build-stop", "step-ok"];
// What the seat of a plan's talk answered and what the check beside it found are handed to the
// plan's session like the author's own words.
export const fromSeat = (event: ChatEvent) =>
  event.kind === "call" && (event.tool === "talk-answer" || event.tool === "talk-check");
// What another chat's session passed to this one is handed to its session too, and starts a turn.
export const arrives = (event: ChatEvent) => event.kind === "call" && ARRIVES.includes(event.tool);
export const toBuilder = (event: ChatEvent) =>
  event.kind === "call" && TO_BUILDER.includes(event.tool);
