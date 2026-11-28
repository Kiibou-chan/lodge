import { expect, test } from "bun:test";
import { keyCheck, proof, runnerKey, sameText, serverKey } from "#core";

const TOKEN = "lodgem_testvector";
const SERVER = "1127704d04d363821f861ed6154be4a224b10d394b432f2598424ebcfffcf398";
const RUNNER = "427f06bfc28e129eae0b0ce7590af9d99407674cc1ae3eeedd8fdfba34b9270a";
const CHECK = "5e6f3b47e903f0f65341039849765545a897c3f0c021768309389b91597700bf";
const PROOF = "1e9c429fea759a15cff2992586306efea987dfcdbf36cc58d54465a8961feb07";

test("keys_match_the_vector", () => {
  expect(serverKey(TOKEN)).toBe(SERVER);
  expect(runnerKey(TOKEN)).toBe(RUNNER);
  expect(keyCheck(RUNNER)).toBe(CHECK);
  expect(proof(SERVER, "AAAA")).toBe(PROOF);
});
test("keys_differ_from_each_other_for_one_token", () => {
  const all = [serverKey(TOKEN), runnerKey(TOKEN), keyCheck(runnerKey(TOKEN)), proof(SERVER, "")];
  expect(new Set(all).size).toBe(4);
  expect(all).not.toContain(TOKEN);
});
test("keys_hash_utf8_bytes", () => {
  expect(serverKey("é")).not.toBe(serverKey("e"));
  expect(serverKey("é")).toMatch(/^[0-9a-f]{64}$/u);
});
test("proof_depends_on_key_and_text", () => {
  expect(proof(SERVER, "AAAB")).not.toBe(PROOF);
  expect(proof(RUNNER, "AAAA")).not.toBe(PROOF);
});
test.each([
  ["abc", "abc", true],
  ["abc", "abd", false],
  ["abc", "ab", false],
  ["", "", true],
  ["", "a", false],
])("same_text %p %p", (a, b, same) => {
  expect(sameText(a, b)).toBe(same);
});
