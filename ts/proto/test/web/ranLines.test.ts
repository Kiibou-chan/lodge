import { expect, test } from "bun:test";
import { withoutRepeatedRan } from "../../web/screens/chat/ranLines.ts";

const ran = (id: string, text: string) => ({ kind: "notice", id, ran: true, text });
const said = (id: string) => ({ kind: "message", id });

test("says which model a turn ran with once, and again only where it changes", () => {
  const items = [
    said("a"),
    ran("b", "The session ran with Sonnet, default effort."),
    said("c"),
    ran("d", "The session ran with Sonnet, default effort."),
    ran("e", "The session ran with Opus, high effort."),
    { kind: "notice", id: "f", ran: false, text: "You stopped the reply." },
    ran("g", "The session ran with Opus, high effort."),
  ];
  expect(withoutRepeatedRan(items).map((item) => item.id)).toEqual(["a", "b", "c", "e", "f"]);
});
