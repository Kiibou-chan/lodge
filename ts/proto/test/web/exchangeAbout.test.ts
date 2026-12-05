import { describe, expect, test } from "bun:test";
import "./jsx.ts";
import { firstSentence } from "../../web/screens/chat/exchangeAbout.ts";

const { exchangeHeading } = await import("../../web/screens/chat/ExchangeHeading.tsx");

describe("the first sentence of a framing message as plain text", () => {
  test("inline mark-up leaves no space before punctuation or inside a word", () => {
    expect(firstSentence("Read [the file](x). Then more.")).toBe("Read the file.");
    expect(firstSentence("The **registry**, then `parsePuzzle`. More.")).toBe(
      "The registry, then parsePuzzle.",
    );
  });

  test("blocks are kept apart by a space", () => {
    expect(firstSentence("# Registry\nNext the registry.")).toBe("Registry Next the registry.");
  });

  test("a message that opens with a table reads its cells", () => {
    expect(firstSentence("| Rule | Ships |\n|---|---|\n| thermo | yes |")).toBe(
      "Rule Ships thermo yes",
    );
  });
});

describe("the heading of an exchange", () => {
  test("with nothing it is about, the heading is the number alone", () => {
    expect(exchangeHeading(3, "", new Map(), () => null)).toBe("Exchange 3");
  });
});
