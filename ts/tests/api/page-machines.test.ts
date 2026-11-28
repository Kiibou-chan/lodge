import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { signed } from "./signed.ts";

class Node {
  textContent = "";
  hidden = false;
  disabled = false;
  value = "";
  type = "";
  children: Node[] = [];
  listeners = new Map<string, (event: unknown) => Promise<void>>();
  append(node: Node) {
    this.children.push(node);
  }
  replaceChildren() {
    this.children = [];
  }
  addEventListener(name: string, listener: (event: unknown) => Promise<void>) {
    this.listeners.set(name, listener);
  }
  async fire(name: string) {
    const listener = this.listeners.get(name);
    if (!listener) throw new Error(`No listener for ${name}`);
    await listener({ preventDefault() {}, currentTarget: this });
  }
  lines(): string[] {
    return [this.textContent, ...this.children.flatMap((c) => c.lines())].filter(Boolean);
  }
}

test("page_gets_a_code_lists_the_machine_and_revokes_it", async () => {
  const w = await signed();
  try {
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
    const load = () =>
      runInNewContext(script, {
        document: { getElementById: byId, createElement: () => new Node() },
        fetch: (path: string, init: RequestInit) =>
          w.call(path.slice("/api/v1/".length), JSON.parse(String(init.body))),
      });
    await load();
    expect(byId("signed-in").hidden).toBe(false);
    expect(byId("machines").children).toHaveLength(0);
    byId("machine-label").value = "laptop";
    await byId("machine-code").fire("submit");
    expect(byId("status").textContent).toBe("");
    const code = /^(\S+) \(until 2026-10-29T09:45:00\+01:00\)$/u.exec(
      byId("code").textContent,
    )?.[1];
    if (code === undefined) throw new Error(`no code shown: ${byId("code").textContent}`);
    const registered = await w.fetch(w.request("machine-register", { code }, null));
    expect(registered.status).toBe(200);
    const { machine } = ((await registered.json()) as { result: { machine: { id: string } } })
      .result;
    await load();
    expect(byId("code").textContent).toBe("");
    expect(byId("machines").lines()).toEqual([`laptop (${machine.id})`, "Revoke"]);
    const revoke = byId("machines").children[0]?.children[0];
    if (!revoke) throw new Error("no Revoke button");
    await revoke.fire("click");
    expect(byId("status").textContent).toBe("");
    expect(await w.accounts.machineKeys(machine.id)).toBeNull();
    expect(byId("machines").lines()).toContain(`laptop (${machine.id})`);
    expect(byId("machines").lines()).not.toContain("Revoke");
  } finally {
    await w.database.close();
  }
});
