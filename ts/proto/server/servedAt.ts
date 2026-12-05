import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Kept outside the repository: one origin per line, such as an address on a private network.
const FILE = join(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "served-at",
);

// The origins a text names, one per line; blank lines and lines starting with "#" name none.
export function originsOf(text: string): readonly string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const url = URL.parse(line);
      const origin =
        url && (url.protocol === "http:" || url.protocol === "https:") ? url.origin : null;
      if (origin === null || !(url?.pathname === "/" && url.search === "" && url.hash === ""))
        throw new Error(`"${line}" in ${FILE} is not an http or https origin.`);
      return origin;
    });
}

// The addresses the prototype is served at besides localhost.
export const servedAt = (): readonly string[] =>
  existsSync(FILE) ? originsOf(readFileSync(FILE, "utf8")) : [];
