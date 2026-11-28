import ts from "typescript";

export const SPAWN_MODULE = "src/runner/spawn.ts";
export const CONFIG_MODULE = "src/runner/config-file.ts";
const LINK_MODULE = "src/runner/websocket-link.ts";
export const SPAWNING = ["Bun.spawn", "Bun.spawnSync", "Bun.$"];
const SHELL = /^(?:.*\/)?(?:ba|da|z|k|c|tc)?sh$|^-[a-z]*c[a-z]*$/u;
const TERMINAL = "pseudo-terminal outside runner/spawn.ts";

export function nameOnly(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    ((ts.isPropertyAccessExpression(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isMethodSignature(parent)) &&
      parent.name === node) ||
    (ts.isBindingElement(parent) && parent.propertyName === node)
  );
}
function inType(node: ts.Node): boolean {
  for (let n = node.parent; n; n = n.parent) if (ts.isTypeNode(n)) return true;
  return false;
}
function keyText(name: ts.PropertyName | undefined): string | undefined {
  if (!name) return undefined;
  if (ts.isComputedPropertyName(name))
    return ts.isStringLiteralLike(name.expression) ? name.expression.text : undefined;
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : undefined;
}
// Bun.x read as the callee, the tag, or the object of a further access.
function directUse(access: ts.PropertyAccessExpression): boolean {
  const p = access.parent;
  return (
    ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression === access) ||
    (ts.isTaggedTemplateExpression(p) && p.tag === access) ||
    ((ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) &&
      p.expression === access)
  );
}
function spawnOptions(node: ts.CallExpression): {
  readonly terminal: boolean;
  readonly literal: boolean;
} {
  const [first, ...rest] = node.arguments;
  const options =
    rest.length > 0 ? rest : first && !ts.isArrayLiteralExpression(first) ? [first] : [];
  const literals = options.filter(ts.isObjectLiteralExpression);
  return {
    terminal: literals.some((o) => o.properties.some((p) => keyText(p.name) === "terminal")),
    literal:
      literals.length === options.length &&
      literals.every((o) => !o.properties.some(ts.isSpreadAssignment)),
  };
}
export function runnerRules(
  node: ts.Node,
  path: string,
  pkg: string | undefined,
  source: ts.SourceFile,
  report: (node: ts.Node, message: string) => void,
): void {
  const runner = pkg === "runner";
  if (ts.isIdentifier(node) && !nameOnly(node) && !inType(node)) {
    const parent = node.parent;
    if (
      runner &&
      node.text === "Bun" &&
      !(ts.isPropertyAccessExpression(parent) && parent.expression === node && directUse(parent))
    )
      report(node, "Bun only by direct property access in runner");
    if (runner && (node.text === "globalThis" || node.text === "global"))
      report(node, "globalThis in runner");
    if (runner && node.text === "fetch") report(node, "fetch in runner outside RunnerIo");
    // core, app, store, and git refuse WebSocket under their own rules.
    if (
      node.text === "WebSocket" &&
      path !== LINK_MODULE &&
      !["core", "app", "store", "git"].includes(pkg ?? "")
    )
      report(node, "WebSocket outside runner/websocket-link.ts");
  }
  if (path !== SPAWN_MODULE) {
    if (ts.isPropertyAccessExpression(node) && node.getText(source) === "Bun.Terminal")
      report(node, TERMINAL);
    if (
      !runner &&
      ts.isElementAccessExpression(node) &&
      node.expression.getText(source) === "Bun" &&
      ts.isStringLiteralLike(node.argumentExpression) &&
      node.argumentExpression.text === "Terminal"
    )
      report(node, TERMINAL);
    if (
      !runner &&
      ts.isObjectBindingPattern(node) &&
      ts.isVariableDeclaration(node.parent) &&
      node.parent.initializer?.getText(source) === "Bun" &&
      node.elements.some((e) => (e.propertyName ?? e.name).getText(source) === "Terminal")
    )
      report(node, TERMINAL);
    if (ts.isCallExpression(node) && SPAWNING.includes(node.expression.getText(source))) {
      const { terminal, literal } = spawnOptions(node);
      if (terminal) report(node, TERMINAL);
      if (!literal) report(node, "spawn options not an object literal outside runner/spawn.ts");
    }
  }
  if (
    runner &&
    (ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)) &&
    SHELL.test(node.text)
  )
    report(node, "shell literal in runner");
}
