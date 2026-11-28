import { expect, test } from "bun:test";
import { base32, isId, isMachineId, isWorkItemId, mintId, ValueError } from "#core";

test("mint_id", () => {
  expect(mintId("d", new Uint8Array(8))).toBe("d-000000");
  expect(mintId("s", new Uint8Array(8).fill(255))).toBe("s-zzzzzz");
  expect(isId("d-3m8qk2")).toBe(true);
  expect(isId("d-3m8qkI")).toBe(false);
  expect(isId("x-3m8qk2")).toBe(false);
});
test("mint_id_reads_six_bytes_into_the_alphabet", () => {
  expect(mintId("d", new Uint8Array([0, 1, 9, 10, 17, 31]))).toBe("d-019ahz");
});
test("mint_id_needs_six_bytes", () => {
  const f = () => mintId("d", new Uint8Array(5));
  expect(f).toThrow(ValueError);
  expect(f).toThrow(/six/u);
});
test.each(["i", "l", "o", "u"].map((c) => [c]))("excluded_letters_are_not_ids %p", (letter) => {
  expect(isId(`d-00000${letter}`)).toBe(false);
});
test.each(
  ["d-3m8qk", "d-3m8qk22", "d-3M8QK2", "d-3m8qk2\n", " d-3m8qk2", "d3m8qk2"].map((c) => [c]),
)("wrong_shapes_are_not_ids %p", (text) => {
  expect(isId(text)).toBe(false);
});
test("work_item_prefixes_mint_and_check_their_own_shape", () => {
  expect(["k", "a", "r"].map((p) => mintId(p as "k" | "a" | "r", new Uint8Array(6)))).toEqual([
    "k-000000",
    "a-000000",
    "r-000000",
  ]);
  expect(isWorkItemId("a", "a-3m8qk2")).toBe(true);
  expect(isWorkItemId("a", "k-3m8qk2")).toBe(false);
  expect(isWorkItemId("k", "k-3m8qkI")).toBe(false);
  expect(isWorkItemId("r", "r-3m8qk2\n")).toBe(false);
  expect(isId("k-3m8qk2")).toBe(false);
});
test.each([
  [[0, 68, 50, 20, 199, 66, 84, 182, 53, 207, 132, 101, 48], 20, "0123456789ABCDEFGHJK"],
  [Array(33).fill(255), 52, "Z".repeat(52)],
  [[255], 1, "Z"],
])("base32_is_crockford_from_the_high_bits %p", (bytes, length, expected) => {
  expect(base32(new Uint8Array(bytes), length)).toBe(expected);
});
test("base32_refuses_too_few_bytes", () => {
  expect(() => base32(new Uint8Array(1), 2)).toThrow(ValueError);
});
test("machine_id", () => {
  const id = mintId("m", new Uint8Array(6));
  expect(id).toBe("m-000000");
  expect(isMachineId(id)).toBe(true);
  for (const text of ["m-00000", "m-0000000", "d-000000", "m-00000i", "-m-000000"])
    expect(isMachineId(text)).toBe(false);
});
