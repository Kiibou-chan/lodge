import { afterAll, expect, test } from "bun:test";
import { CliError, namedServer, run } from "#cli";
import { cleanupProjects } from "../e2e/project.ts";
import { answer, clientHarness } from "./client-support.ts";

afterAll(cleanupProjects);

const { cli } = await clientHarness();

test.each([
  ["https://lodge.example/work", { url: "https://lodge.example", project: "work" }],
  ["https://lodge.example:8443/a-1", { url: "https://lodge.example:8443", project: "a-1" }],
  ["http://localhost:4000/work", { url: "http://localhost:4000", project: "work" }],
] as const)("lodge_server_names_the_url_and_the_project %s", (value, place) => {
  expect(namedServer(value)).toEqual(place);
});
test.each([
  "https://lodge.example",
  "https://lodge.example/",
  "https://lodge.example/work/more",
  "https://lodge.example/Work",
  "https://lodge.example/work?x=1",
  "http://lodge.example/work",
  "https://someone@lodge.example/work",
  "lodge.example/work",
])("lodge_server_refuses_anything_else %s", (value) => {
  expect(() => namedServer(value)).toThrow(CliError);
  expect(() => namedServer(value)).toThrow(/^LODGE_SERVER: /);
});
async function urlOf(env: Record<string, string>) {
  const urls: string[] = [];
  let err = "";
  const code = await run(["session", "show", "r-000001"], {
    cwd: cli.root,
    env: { LODGE_TOKEN: "t", ...env },
    version: "0.3.0",
    fetch: async (request) => {
      urls.push(request.url);
      return answer(
        { error: { kind: "not-found", message: "no session named r-000001" } },
        "0.3.0",
        404,
      );
    },
    out: () => {},
    err: (t) => {
      err += t;
    },
  });
  return { code, urls, err };
}
test("the_command_sends_to_lodge_server_when_it_is_set_and_to_the_settings_otherwise", async () => {
  expect((await urlOf({ LODGE_SERVER: "https://other.example/elsewhere" })).urls).toEqual([
    "https://other.example/api/v1/session-show",
  ]);
  const fallback = await urlOf({});
  expect(fallback.urls).toHaveLength(1);
  expect(fallback.urls[0]).not.toContain("other.example");
});
test("the_command_refuses_a_malformed_lodge_server_and_sends_nothing", async () => {
  const r = await urlOf({ LODGE_SERVER: "https://other.example" });
  expect(r.urls).toEqual([]);
  expect(r.code).not.toBe(0);
  expect(r.err).toContain("LODGE_SERVER");
});
