import { runInNewContext } from "node:vm";
import type { runnerWorld } from "./runner-world.ts";

export class Node {
  textContent = "";
  hidden = false;
  disabled = false;
  value = "";
  type = "";
  children: Node[] = [];
  parent: Node | undefined;
  listeners = new Map<string, (event: unknown) => Promise<void>>();
  append(node: Node) {
    node.parent = this;
    this.children.push(node);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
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
  find(text: string): Node | undefined {
    if (this.textContent === text) return this;
    for (const child of this.children) {
      const found = child.find(text);
      if (found) return found;
    }
    return undefined;
  }
  lines(): string[] {
    return [this.textContent, ...this.children.flatMap((c) => c.lines())].filter(Boolean);
  }
}
// The page loaded against the world; `sent` holds every operation and body it sent.
export async function page(w: Awaited<ReturnType<typeof runnerWorld>>) {
  const nodes = new Map<string, Node>();
  const byId = (name: string) => {
    let node = nodes.get(name);
    if (!node) {
      node = new Node();
      nodes.set(name, node);
    }
    return node;
  };
  const sent: [string, Record<string, unknown>][] = [];
  const script = await (await w.fetch(new Request("https://lodge.test/page.js"))).text();
  await runInNewContext(script, {
    document: { getElementById: byId, createElement: () => new Node() },
    fetch: (path: string, init: RequestInit) => {
      const op = path.slice("/api/v1/".length),
        body = JSON.parse(String(init.body));
      sent.push([op, body]);
      return w.call(op, body);
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  return { byId, sent };
}
export const click = async (parent: Node, label: string) => {
  const control = parent.find(label);
  if (!control) throw new Error(`no ${label} in ${parent.lines().join(" | ")}`);
  await control.fire("click");
};
