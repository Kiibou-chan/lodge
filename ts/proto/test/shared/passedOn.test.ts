import { describe, expect, test } from "bun:test";
import type { PassCall } from "../../shared/passCalls.ts";
import { passedOn } from "../../shared/passedOn.ts";
import { listedCall } from "./fixtures.ts";

describe("matters passed on from a plan", () => {
  test("an answer in the project chat is attached to the originating matter", () => {
    const at = "2026-01-01";
    const call = (id: string, data: PassCall) => listedCall(id, data);
    const details = { of: "shelf", text: "The garden needs beds.", needs: "A list of beds." };
    const matter = "beds";
    const events = [
      call(matter, { tool: "pass-on", ...details }),
      call("arrival", { tool: "passed-on", matter, ...details }),
      call("other", { tool: "pass-back", matter: "paths", text: "List paths." }),
    ];
    expect(passedOn(events)).toEqual([
      { ...details, id: matter, at, arrived: "arrival", answer: null },
    ]);
    const text = "List beds by season.";
    events.push(call("answer", { tool: "pass-back", matter, text }));
    expect(passedOn(events)[0]?.answer).toEqual({ id: "answer", at, text });
  });
});
