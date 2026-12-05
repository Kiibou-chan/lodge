// The address of a file's block in the code of one plan's shape, which the plan check's findings
// link to.
export const fileAnchor = (of: string, path: string) => `shape-${of}-file-${path}`;

// The path a link to a file of this plan's shape names; null for any other address.
export function pathOfAnchor(of: string, hash: string): string | null {
  const prefix = fileAnchor(of, "");
  const address = hash.startsWith("#") ? hash.slice(1) : hash;
  return address.startsWith(prefix) && address.length > prefix.length
    ? address.slice(prefix.length)
    : null;
}
