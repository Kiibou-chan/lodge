import { describe, expect, test } from "bun:test";
import type { BuildView } from "../../shared/build.ts";
import { buildActions } from "../../web/screens/build/buildActions.ts";

const first = "shelf-first";
const second = "shelf-second";
const asking = { run: first, outcome: "asks", waiting: [] } as const;
const built = { run: second, outcome: "built", waiting: [] } as const;

describe("buildActions", () => {
  test("makes an earlier builder question read-only", () => {
    expect(buildActions(asking, second, "look", false).answer).toBe(false);
  });

  test("hides send-back controls on an earlier result", () => {
    expect(buildActions({ ...built, run: first }, second, "look", false).sendBack).toBe(false);
  });

  test("keeps the current builder question answerable", () => {
    expect(buildActions(asking, first, "asks", false).answer).toBe(true);
  });

  test("withholds acceptance while a finding still needs an answer", () => {
    const finding = {
      kind: "finding",
      id: "shelf-edge",
      check: "as-planned",
      text: "The seed shelf needs a lip.",
      about: null,
      answer: null,
    } satisfies BuildView["waiting"][number];
    expect(buildActions({ ...built, waiting: [finding] }, second, "look", true).accept).toBe(false);
  });

  test("offers acceptance when the current build requires review and has no open items", () => {
    expect(buildActions(built, second, "look", true).accept).toBe(true);
  });
});
