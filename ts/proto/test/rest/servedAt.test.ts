import { describe, expect, test } from "bun:test";
import { originsOf } from "../../server/servedAt.ts";

describe("the addresses the prototype is served at", () => {
  test("reads one origin per line and skips blank lines and comments", () => {
    const text =
      "# the tailnet\nhttps://shelf-host.example.invalid:8445/\n\n  http://garden.example.invalid  \n";
    expect(originsOf(text)).toEqual([
      "https://shelf-host.example.invalid:8445",
      "http://garden.example.invalid",
    ]);
  });

  test("names nothing for an empty file", () => {
    expect(originsOf("")).toEqual([]);
  });

  test("refuses a line that is not an http or https address", () => {
    expect(() => originsOf("shelf-host:8445")).toThrow('"shelf-host:8445"');
    expect(() => originsOf("ftp://shelf.example.invalid")).toThrow('"ftp://shelf.example.invalid"');
  });

  test("refuses an address with a path, since an origin has none", () => {
    expect(() => originsOf("https://shelf.example.invalid/records")).toThrow(
      '"https://shelf.example.invalid/records"',
    );
  });
});
