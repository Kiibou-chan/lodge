import { expect, test } from "bun:test";
import { project } from "./project.ts";

const refusal = (url: string) =>
  `lodge: only the signed-in person sees the waiting list across projects, and this command acts only with an agent token; open ${url}/ in a browser and sign in\n`;

test("waiting_all_is_refused_for_an_agent_token_and_names_the_page", async () => {
  const p = await project();
  await p.run("init");
  expect(await p.run("waiting", "--all")).toEqual({ code: 2, out: "", err: refusal(p.url) });
});
test("waiting_all_asks_the_server_nothing", async () => {
  const p = await project({ unreachable: true });
  expect(await p.run("waiting", "--all")).toEqual({ code: 2, out: "", err: refusal(p.url) });
});
