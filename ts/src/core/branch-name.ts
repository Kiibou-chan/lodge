const PLAIN = "branch must be a name of letters, digits, and . _ / -, not starting with a symbol";

// Why name is not a branch lodge accepts; every name it accepts, git check-ref-format --branch accepts.
export function branchNameProblem(name: string): string | null {
  if (!/^[A-Za-z0-9]/u.test(name) || /[^A-Za-z0-9._/-]/u.test(name) || name.includes(".."))
    return PLAIN;
  if (name === "HEAD") return "branch must not be HEAD";
  const parts = name.split("/");
  if (parts.some((part) => part === "" || part.startsWith(".") || part.endsWith(".lock")))
    return "branch must have no empty part, and no part starting with . or ending in .lock";
  if (name.endsWith(".")) return "branch must not end in .";
  return null;
}
