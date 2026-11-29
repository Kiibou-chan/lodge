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
  parent: Node | undefined;
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this);
  }
  append(node: Node) {
    node.parent = this;
    this.children.push(node);
  }
  replaceChildren() {
    this.children = [];
  }
  listeners = new Map<string, (event: unknown) => Promise<void>>();
  addEventListener(name: string, listener: (event: unknown) => Promise<void>) {
    this.listeners.set(name, listener);
  }
  find(text: string): Node | undefined {
    if (this.textContent === text) return this;
    for (const child of this.children) {
      const found = child.find(text);
      if (found) return found;
    }
    return undefined;
  }
  async click() {
    await this.listeners.get("click")?.({ preventDefault() {}, currentTarget: this });
  }
  lines(): string[] {
    return [this.textContent, ...this.children.flatMap((c) => c.lines())].filter(Boolean);
  }
}
async function page(
  seed: (w: Awaited<ReturnType<typeof ceremony>>) => Promise<void>,
  mock?: (operation: string, body: Record<string, unknown>) => unknown,
) {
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
    fetch: (path: string, init: RequestInit) => {
      const operation = path.slice("/api/v1/".length),
        body = JSON.parse(String(init.body));
      const answer = mock?.(operation, body);
      return answer === undefined
        ? w.call(operation, body, cookie)
        : Response.json({ result: answer });
    },
  });
  return {
    waiting: byId("waiting"),
    status: byId("status"),
    held: byId("held"),
    tokens: byId("tokens"),
    close: () => w.database.close(),
  };
}

test("page_lists_what_waits_across_projects", async () => {
  const { waiting, status, close } = await page(async (w) => {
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
  await close();
});
test("page_says_when_nothing_waits", async () => {
  const { waiting, close } = await page(async () => {});
  expect(waiting.lines()).toEqual(["Nothing waits for you."]);
  await close();
});
test("page_draws_the_rest_when_the_waiting_list_fails", async () => {
  const { waiting, held, tokens, status, close } = await page(async (w) => {
    const lodgeFor = w.options.lodgeFor;
    (w.options as { lodgeFor: typeof lodgeFor }).lodgeFor = (...args) => {
      const lodge = lodgeFor(...args);
      lodge.waitingFor = async () => {
        throw new Error("synthetic failure");
      };
      return lodge;
    };
  });
  expect(waiting.lines()).toEqual([
    "The waiting list could not be read: the server failed; see its log",
  ]);
  expect(status.textContent).toBe("");
  expect(held.lines()).toContain("Nothing held for approval.");
  expect(tokens.children.length).toBeGreaterThan(0);
  await close();
});
for (const control of ["Approve", "Decline"] as const) {
  test(`page_redraws_the_waiting_list_after_${control.toLowerCase()}`, async () => {
    const { waiting, held, status, close } = await page(async (w) => {
      await w.fetch(w.request("add", { project: "work", drafts: [["held.md", draft()]] }));
    });
    expect(waiting.lines()[0]).toBe("work: held draft: Keep transcripts");
    if (control === "Approve") await held.find("Approve")?.click();
    else {
      const form = held.find("Decline")?.parent;
      const reason = form?.find("Reason for declining ")?.children[0];
      if (!form || !reason) throw new Error("no decline form");
      reason.value = "Not now.";
      await form.listeners.get("submit")?.({ preventDefault() {}, currentTarget: form });
    }
    expect(status.textContent).toBe("");
    expect(waiting.lines()).toEqual(["Nothing waits for you."]);
    await close();
  });
}

for (const control of ["Go", "Send back"] as const) {
  test(`page_answers_a_go_item_with_${control.toLowerCase().replaceAll(" ", "_")}`, async () => {
    let moved = false;
    const calls: [string, Record<string, unknown>][] = [];
    const item = {
      project: "work",
      kind: "go",
      question: "Review the page",
      by: "builder",
      at: "2026-11-28T09:00:00Z",
      options: [],
      about: { id: "k-sample", title: "The page" },
      task: { id: "k-sample", title: "The page", step: "review" },
      basis: "reported",
      answers: [
        { operation: "go", fields: { project: "work", task: "k-sample" }, needs: [] },
        {
          operation: "back",
          fields: { project: "work", task: "k-sample" },
          needs: ["reason", "target"],
        },
      ],
    };
    const p = await page(
      async () => {},
      (op, body) => {
        if (op === "waiting-across") return moved ? [] : [item];
        if (op === "go" || op === "back") {
          calls.push([op, body]);
          moved = true;
          return { kind: "moved" };
        }
        return undefined;
      },
    );
    try {
      expect(p.waiting.find("Go")).toBeDefined();
      expect(p.waiting.find("Send back")).toBeDefined();
      if (control === "Go") await p.waiting.find("Go")?.click();
      else {
        const form = p.waiting.find("Send back")?.parent;
        const reason = form?.find("Reason for sending back ")?.children[0];
        const target = form?.find("Target step ")?.children[0];
        if (!form || !reason || !target) throw new Error("missing send-back form");
        reason.value = "Fix the heading.";
        target.value = "build";
        await form.listeners.get("submit")?.({ preventDefault() {}, currentTarget: form });
      }
      expect(calls).toEqual([
        [
          control === "Go" ? "go" : "back",
          {
            project: "work",
            task: "k-sample",
            ...(control === "Go" ? {} : { target: "build", reason: "Fix the heading." }),
          },
        ],
      ]);
      expect(p.status.textContent).toBe("");
      expect(p.waiting.lines()).toEqual(["Nothing waits for you."]);
    } finally {
      await p.close();
    }
  });
}
