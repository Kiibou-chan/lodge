import { describe, expect, test } from "bun:test";
import { shapeMore } from "../../server/chats/shapeMore.ts";
import type { PlanRead, ShapeFile } from "../../shared/planCalls.ts";
import { plansOf } from "../../shared/plans.ts";
import { listedCall } from "../shared/fixtures.ts";

const calls: readonly PlanRead[] = [
  { tool: "part", name: "Seed shelf", text: "Keep a list of seeds." },
  { tool: "part-plan", part: "shelf", task: "shelf-task" },
  { tool: "contract", of: "shelf", lines: [{ text: "List seeds.", from: [] }] },
];
const plans = plansOf(calls.map((call, at) => listedCall(at === 0 ? "shelf" : String(at), call)));
const plan = plans[0];
if (!plan) throw new Error("The shelf plan is missing.");

const files: readonly ShapeFile[] = [
  {
    path: "src/shelf.ts",
    state: "new",
    things: [
      { name: "addSeed", text: "Put a seed on the shelf." },
      { name: "Seed", text: "A seed." },
    ],
  },
];
const body = (signature: unknown) => ({
  files: [{ things: [{ signature }, {}] }],
});
const written = (signature: unknown) => {
  const more = shapeMore(body(signature), files, plan, plans);
  return more.files[0]?.things[0]?.signature;
};

describe("signatures in a shape", () => {
  test("a signature is stored with its types parsed into terms", () => {
    expect(
      written({
        params: [
          { name: "seed", type: "Seed" },
          { name: "shelf", type: "map of text to list of Seed" },
        ],
        returns: "id of Seed, or none",
        fails: ["Full", "Duplicate"],
        later: true,
        written: "async function addSeed(seed: Seed): Promise<SeedId | null>",
      }),
    ).toEqual({
      params: [
        { name: "seed", type: { is: "named", name: "Seed" } },
        {
          name: "shelf",
          type: {
            is: "map",
            key: { is: "text" },
            value: { is: "list", of: { is: "named", name: "Seed" } },
          },
        },
      ],
      returns: { is: "maybe", of: { is: "id", of: "Seed" } },
      fails: ["Full", "Duplicate"],
      later: true,
      written: "async function addSeed(seed: Seed): Promise<SeedId | null>",
    });
  });

  test("a signature may leave out what the name does not have", () => {
    expect(written({ params: [] })).toEqual({ params: [] });
    expect(written({ params: [], later: false })).toEqual({ params: [] });
  });

  test("a type that does not parse is refused with the thing, the parameter, and the bad part", () => {
    expect(() => written({ params: [{ name: "seed", type: "seed list" }] })).toThrow(
      /addSeed.*seed.*“seed list”/s,
    );
    expect(() => written({ params: [], returns: "list of" })).toThrow(/returns.*“list of”/s);
  });

  test("the other parts of a signature are checked", () => {
    expect(() => written("text")).toThrow("signature");
    expect(() => written({ params: [{ type: "text" }] })).toThrow(/needs "name"/);
    expect(() =>
      written({
        params: [
          { name: "a", type: "text" },
          { name: "a", type: "text" },
        ],
      }),
    ).toThrow("twice");
    expect(() => written({ params: [], fails: ["not a name"] })).toThrow("“not a name”");
    expect(() => written({ params: [], later: "yes" })).toThrow('"later"');
    expect(() => written({})).toThrow('"params"');
  });
});
