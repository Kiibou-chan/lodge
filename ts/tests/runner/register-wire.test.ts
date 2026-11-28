import { afterEach, expect, test } from "bun:test";
import type { Machine } from "#app";
import { readConfig, runnerCommand } from "#runner";
import { world } from "../api/world.ts";
import { cleanup, harness } from "./runner-io.ts";

afterEach(cleanup);

test("register_against_the_api_handler_stores_the_machine_it_registered", async () => {
  const w = await world();
  const issued = (await (await w.asPerson("machine-code", { label: "laptop" })).json()) as {
    result: { code: string };
  };
  const h = harness((request) => w.fetch(request), undefined, `${issued.result.code}\n`);
  const io = { ...h.io, version: w.options.version };
  expect(await runnerCommand(["register", "https://lodge.test"], io)).toBe(0);
  const listed = (await (await w.asPerson("machines")).json()) as { result: Machine[] };
  const [machine] = listed.result;
  const config = readConfig(h.config);
  expect(config.machine).toBe(machine?.id ?? "");
  expect(config.server).toBe("https://lodge.test");
});
