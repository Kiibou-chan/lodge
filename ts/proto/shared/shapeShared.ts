// Which names of a shape of the code are shared, so that they need a signature: a name that a
// name of another step uses, takes, or returns, or that another plan's shape names. A name used
// inside one step keeps a name and a description.
import type { Plan } from "./plans.ts";
import { isData } from "./shapeData.ts";
import type { Name, ShapeGraph } from "./shapeMap.ts";
import { termNames } from "./shapeTerms.ts";

// A data structure is its fields, and a thing of kind other is a data file or a constant, which
// are no calls; the other names may take a signature.
const canSign = (name: Name) => !isData(name) && name.kind !== "other";
const takesSignature = (name: Name) => name.side === "own" && canSign(name);

// The keys of the names of this shape that another plan's shape names as `<plan ID>:path:name`.
function namedByOthers(plan: Plan, plans: readonly Plan[], graph: ShapeGraph): Set<string> {
  const prefix = `${plan.of}:`;
  const keys = new Set<string>();
  for (const other of plans)
    if (other.of !== plan.of) {
      const refs = [
        ...other.shape.files.flatMap((file) =>
          file.things.flatMap((thing) => [
            ...(thing.uses ?? []),
            ...(thing.takes ?? []),
            ...(thing.returns ?? []),
          ]),
        ),
        ...other.shape.entries.flatMap((entry) => entry.uses),
      ];
      for (const ref of refs.filter((each) => each.startsWith(prefix))) {
        const found = graph.resolve(ref.slice(prefix.length));
        if ("target" in found) keys.add(found.target.key);
      }
    }
  return keys;
}

// The keys of the names of this shape that need a signature.
export function sharedNames(plan: Plan, plans: readonly Plan[], graph: ShapeGraph): Set<string> {
  const shared = namedByOthers(plan, plans, graph);
  for (const line of graph.lines) {
    const user = graph.names.get(line.from);
    const used = graph.names.get(line.to);
    if (user?.step && used?.step && user.step !== used.step) shared.add(used.key);
  }
  return new Set(
    [...shared].filter((key) => {
      const name = graph.names.get(key);
      return name !== undefined && takesSignature(name);
    }),
  );
}

export interface SignatureFinding {
  readonly path: string;
  readonly name: string;
  readonly text: string;
}

// The types a signature names.
const typeNames = (name: Name) =>
  name.signature
    ? [
        ...name.signature.params.map((param) => param.type),
        ...(name.signature.returns ? [name.signature.returns] : []),
      ].flatMap(termNames)
    : [];

// What the plan check finds about signatures in a shape that is still being written, in file
// order: a shared name without one, a name with one that nothing else uses, a type in a signature
// that names nothing, and a name of another plan's shape that this shape uses without one.
export function signatureFindings(
  plan: Plan,
  plans: readonly Plan[],
  graph: ShapeGraph,
): readonly SignatureFinding[] {
  if (plan.shape.state === "accepted") return [];
  const shared = sharedNames(plan, plans, graph);
  return graph.files.flatMap((file) =>
    file.names.flatMap((key): SignatureFinding[] => {
      const name = graph.names.get(key);
      if (!name?.path) return [];
      const at = { path: name.path, name: name.name };
      const found: SignatureFinding[] = [];
      if (shared.has(key) && !name.signature)
        found.push({
          ...at,
          text: "Another step or plan uses this name, so it needs a signature.",
        });
      if (!shared.has(key) && name.signature)
        found.push({
          ...at,
          text: "No other step or plan uses this name, so it needs no signature: remove the signature.",
        });
      for (const type of typeNames(name)) {
        const resolved = graph.resolve(type);
        if ("refused" in resolved && resolved.refused.includes(" is the name of "))
          found.push({ ...at, text: `The type ${resolved.refused}.` });
        else if (!("target" in resolved))
          found.push({
            ...at,
            text: `The type “${type}” in this signature is no name of this shape, of another plan's shape, or outside the code: fix the spelling, or add it to outside.`,
          });
      }
      for (const line of graph.lines.filter((each) => each.from === key)) {
        const used = graph.names.get(line.to);
        const owner = plans.find((each) => each.of === used?.plan);
        if (
          used?.side === "other" &&
          !used.signature &&
          canSign(used) &&
          owner?.shape.state !== "accepted"
        )
          found.push({
            ...at,
            text: `The name “${used.bare}” of the shape of “${used.planName}” has no signature yet: ask for one in that plan.`,
          });
      }
      return found;
    }),
  );
}
