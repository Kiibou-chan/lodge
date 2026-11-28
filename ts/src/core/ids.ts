import { ValueError } from "./errors.ts";

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const ID = new RegExp(`^[dsq]-[${ALPHABET}]{6}$`, "u");
export function isId(text: string): boolean {
  return ID.test(text);
}
// k: a task, a: an artefact, r: a session, m: a machine.
export function mintId(
  prefix: "d" | "s" | "q" | "k" | "a" | "r" | "m",
  entropy: Uint8Array,
): string {
  if (entropy.length < 6)
    throw new ValueError(`an identifier needs at least six entropy bytes, got ${entropy.length}`);
  return `${prefix}-${Array.from(entropy.slice(0, 6), (b) => ALPHABET[b % 32]).join("")}`;
}
