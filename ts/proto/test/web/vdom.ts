import type { ComponentChild, VNode } from "preact";

// A tree of elements written as HTML text, for components that use no hooks: function components
// are called, elements and text written out.
export function html(node: ComponentChild): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(html).join("");
  const vnode = node as VNode<Record<string, unknown>>;
  const { children, ...props } = vnode.props;
  if (typeof vnode.type === "function")
    return html((vnode.type as (props: unknown) => ComponentChild)(vnode.props));
  const attrs = Object.entries(props)
    .filter(([key, value]) => value !== undefined && value !== false && !key.startsWith("on"))
    .map(([key, value]) => (value === true ? ` ${key}` : ` ${key}="${String(value)}"`))
    .join("");
  const body = html(children as ComponentChild);
  return `<${String(vnode.type)}${attrs}>${body}</${String(vnode.type)}>`;
}

export const text = (markup: string): string => markup.replace(/<[^>]*>/g, "");
