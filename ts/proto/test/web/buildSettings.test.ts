import { expect, test } from "bun:test";
import type { ScopeValue } from "../../web/api/settings.ts";
import { buildsWithoutMe } from "../../web/screens/settings/withoutMe.ts";

const value = (own: string | null, above: string): ScopeValue =>
  ({ own, above: { value: above, from: { kind: "all" } } }) as ScopeValue;

test("the setting counts as on where it is on here or above, and builds then run every command", () => {
  expect(buildsWithoutMe({})).toBe(false);
  expect(buildsWithoutMe({ "build.without": value(null, "off") })).toBe(false);
  expect(buildsWithoutMe({ "build.without": value(null, "on") })).toBe(true);
  expect(buildsWithoutMe({ "build.without": value("off", "on") })).toBe(false);
  expect(buildsWithoutMe({ "build.without": value("on", "off") })).toBe(true);
});
