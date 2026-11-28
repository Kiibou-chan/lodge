import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { draft } from "./person-fixtures.ts";
import { ceremony } from "./signed.ts";

class Node {
  textContent = "";
  hidden = false;
  disabled = false;
  value = "";
  children: Node[] = [];
  append(node: Node) {
    this.children.push(node);
  }
  replaceChildren() {
    this.children = [];
  }
  addEventListener() {}
  lines(): string[] {
    return [this.textContent, ...this.children.flatMap((c) => c.lines())].filter(Boolean);
  }
}
async function page(seed: (w: Awaited<ReturnType<typeof ceremony>>) => Promise<void>) {
  const w = await ceremony();
  const registered = await w.register();
  const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
  if (!cookie) throw new Error("Missing session cookie");
  await seed(w);
  const nodes = new Map<string, Node>();
  const byId = (name: string) => {
    let node = nodes.get(name);
    if (!node) {
      node = new Node();
      nodes.set(name, node);
    }
    return node;
  };
  const script = await (await w.fetch(new Request("https://lodge.test/page.js"))).text();
  await runInNewContext(script, {
    document: { getElementById: byId, createElement: () => new Node() },
    fetch: (path: string, init: RequestInit) =>
      w.call(path.slice("/api/v1/".length), JSON.parse(String(init.body)), cookie),
  });
  await w.database.close();
  return { waiting: byId("waiting"), status: byId("status") };
}

test("page_lists_what_waits_across_projects", async () => {
  const { waiting, status } = await page(async (w) => {
    const added = await (
      await w.fetch(w.request("add", { project: "work", drafts: [["d.md", draft("builder")]] }))
    )
      .text()
      .then(JSON.parse);
    await w.fetch(
      w.request("ask", {
        project: "work",
        ref: added.result.ids[0],
        raises: "question",
        by: "builder",
        text: "Whole or summarised?",
      }),
    );
  });
  expect(status.textContent).toBe("");
  expect(waiting.children).toHaveLength(1);
  const lines = waiting.lines();
  expect(lines[0]).toBe("work: thread: Whole or summarised?");
  expect(lines).toContainEqual(expect.stringMatching(/^About: d-\w+ Keep transcripts$/u));
  expect(lines).toContainEqual(expect.stringMatching(/^Asked by: builder at 20\d\d-/u));
});
test("page_says_when_nothing_waits", async () => {
  const { waiting } = await page(async () => {});
  expect(waiting.lines()).toEqual(["Nothing waits for you."]);
});
