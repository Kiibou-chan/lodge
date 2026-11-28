import { afterAll, expect, test } from "bun:test";
import { cleanupProjects, project } from "./project.ts";

afterAll(cleanupProjects);

const refusal = (url: string) =>
  `lodge: the waiting list across projects is on the server's page at ${url}/, for the signed-in person\n`;

test("waiting_all_is_refused_for_an_agent_token_and_names_the_page", async () => {
  const p = await project();
  await p.run("init");
  expect(await p.run("waiting", "--all")).toEqual({ code: 2, out: "", err: refusal(p.url) });
});
test("waiting_all_asks_the_server_nothing", async () => {
  const p = await project({ unreachable: true });
  expect(await p.run("waiting", "--all")).toEqual({ code: 2, out: "", err: refusal(p.url) });
});
