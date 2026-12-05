import { expect, test } from "bun:test";
import { buildHands } from "../../server/chats/buildChat.ts";

const failing = (message: string) => ({
  coordinate: async () => {
    throw new Error(message);
  },
  back: async () => {},
  accept: async () => {},
});

test("a refusal that only the author can settle tells the coordinator so", async () => {
  const hands = buildHands(
    () =>
      failing(
        "Lodge could not open a working copy safely. Choose another project folder in Settings.",
      ),
    () => false,
  );
  const refusal = await hands.build("garden", "s1").catch(String);
  expect(refusal).toContain("Settings");
  expect(refusal).toContain("tell the author");
  expect(refusal).toContain("waits for them");
});

test("a refusal the coordinator can act on is passed on as it is", async () => {
  const hands = buildHands(
    () => failing("This step is not ready."),
    () => false,
  );
  const refusal = await hands.build("garden", "s1").catch(String);
  expect(refusal).toBe("Error: This step is not ready.");
});

test("a refusal that already tells the coordinator to tell the author gets no second instruction", async () => {
  const hands = buildHands(
    () => failing("This project has no folder. Tell the author to choose one in Settings."),
    () => false,
  );
  const refusal = await hands.build("garden", "s1").catch(String);
  expect(refusal).toBe(
    "Error: This project has no folder. Tell the author to choose one in Settings.",
  );
});
