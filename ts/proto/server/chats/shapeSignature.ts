// The `signature` of a thing in the `shape` tool's input, checked and stored with its types parsed
// into terms. A refusal names the thing, the part of the signature, and the type that does not
// parse.
import { parseType, type Term } from "../../shared/shapeTerms.ts";
import type { Param, Signature } from "../../shared/shapeTypes.ts";

type Body = Readonly<Record<string, unknown>>;

const IDENTIFIER = /^\w+$/;

function termOf(text: unknown, where: string): Term {
  if (typeof text !== "string") throw new Error(`${where} needs a type, written in plain words`);
  const found = parseType(text);
  if ("refused" in found) throw new Error(`${where}: ${found.refused}`);
  return found.term;
}

function paramsOf(given: unknown, where: string): readonly Param[] {
  if (!Array.isArray(given))
    throw new Error(`write "params" for ${where} as a list, empty when it takes nothing`);
  const params = given.map((each): Param => {
    const param = (typeof each === "object" && each !== null ? each : {}) as Body;
    const name = param["name"];
    if (typeof name !== "string" || name.trim() === "")
      throw new Error(`a parameter in ${where} needs "name" as text`);
    const trimmed = name.trim();
    return { name: trimmed, type: termOf(param["type"], `${where}, parameter “${trimmed}”`) };
  });
  const seen = new Set<string>();
  for (const param of params) {
    if (seen.has(param.name))
      throw new Error(
        `${where} names the parameter “${param.name}” twice: give each parameter its own name`,
      );
    seen.add(param.name);
  }
  return params;
}

function failsOf(fails: unknown, where: string): readonly string[] {
  if (fails === undefined) return [];
  if (!Array.isArray(fails) || fails.some((each) => typeof each !== "string"))
    throw new Error(`write "fails" in ${where} as a list of names of failures`);
  return (fails as string[]).map((each) => {
    if (!IDENTIFIER.test(each.trim()))
      throw new Error(
        `“${each}” in "fails" of ${where} is not a name: write one word, such as NotFound`,
      );
    return each.trim();
  });
}

export function signatureOf(raw: unknown, of: string): Signature {
  const where = `the signature of ${of}`;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new Error(
      `write ${where} as an object with "params" and, where they apply, "returns", "fails", "later", and "written"`,
    );
  const body = raw as Body;
  const params = paramsOf(body["params"], where);
  const fails = failsOf(body["fails"], where);
  const later = body["later"];
  if (later !== undefined && typeof later !== "boolean")
    throw new Error(`write "later" in ${where} as true or false`);
  const written = body["written"];
  if (written !== undefined && typeof written !== "string")
    throw new Error(`write "written" in ${where} as text: the signature in the project's language`);
  return {
    params,
    ...(body["returns"] !== undefined
      ? { returns: termOf(body["returns"], `${where}, "returns"`) }
      : {}),
    ...(fails.length > 0 ? { fails } : {}),
    ...(later === true ? { later: true } : {}),
    ...(typeof written === "string" && written.trim() !== "" ? { written: written.trim() } : {}),
  };
}
