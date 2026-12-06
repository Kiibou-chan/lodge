import { expect, test } from "bun:test";
import { drawerAfter } from "../../web/parts/chatDrawer.ts";

test("the drawer opens, folds, maximises, and restores", () => {
  expect(drawerAfter("closed", "open")).toBe("drawer");
  expect(drawerAfter("drawer", "maximise")).toBe("maximised");
  expect(drawerAfter("maximised", "restore")).toBe("drawer");
  expect(drawerAfter("drawer", "close")).toBe("closed");
  expect(drawerAfter("maximised", "close")).toBe("closed");
});

test("Escape restores a maximised chat first and folds a drawer", () => {
  expect(drawerAfter("maximised", "escape")).toBe("drawer");
  expect(drawerAfter("drawer", "escape")).toBe("closed");
  expect(drawerAfter("closed", "escape")).toBe("closed");
});

test("a closed drawer cannot be maximised or restored", () => {
  expect(drawerAfter("closed", "maximise")).toBe("closed");
  expect(drawerAfter("closed", "restore")).toBe("closed");
});
