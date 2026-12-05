import { dlopen } from "bun:ffi";
import { close, constants, fstat, readFile } from "node:fs";
import { open } from "node:fs/promises";
import { parse, sep } from "node:path";
import { promisify } from "node:util";

const darwin = process.platform === "darwin";
const linux = process.platform === "linux";
const closeOnExec = darwin ? 0x1000000 : 0x80000;
const directory = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
const file = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const symbols = { openat: { args: ["i32", "cstring", "i32"], returns: "i32" } } as const;

function loadOpenAt() {
  if (darwin) return dlopen("/usr/lib/libSystem.B.dylib", symbols);
  try {
    return dlopen("libc.so.6", symbols);
  } catch {
    return dlopen("libc.so", symbols);
  }
}

const statFd = promisify(fstat);
const readFd = promisify(readFile);
const closeFd = promisify(close);
let native: ReturnType<typeof loadOpenAt> | undefined;

function openAt(parent: number, name: string, flags: number) {
  native ??= loadOpenAt();
  const fd = native.symbols.openat(parent, Buffer.from(`${name}\0`), flags | closeOnExec);
  if (fd < 0)
    throw new Error(
      "The project file could not be opened because it is a link. Choose a file inside the project.",
    );
  return fd;
}

// Each lookup starts from the open parent directory and refuses links at that level.
export async function openProjectFile(path: string) {
  const { root } = parse(path);
  const parts = path.slice(root.length).split(sep);
  const leaf = parts.pop();
  if (!linux && !darwin)
    throw new Error(
      "Reading project files needs Linux or macOS. Run the prototype on one of them.",
    );
  if (
    !root ||
    !leaf ||
    [leaf, ...parts].some((part) => !part || part === "." || part === ".." || part.includes("\0"))
  )
    throw new Error("Choose a file inside the project's folder.");
  const base = await open(root, directory);
  let parent = base.fd;
  try {
    for (const part of parts) {
      const next = openAt(parent, part, directory);
      const previous = parent;
      parent = next;
      if (previous !== base.fd) await closeFd(previous);
    }
    const fd = openAt(parent, leaf, file);
    return {
      stat: () => statFd(fd, { bigint: false }),
      readFile: ({ encoding }: { encoding: "utf8" }) => readFd(fd, encoding),
      close: () => closeFd(fd),
    };
  } finally {
    try {
      if (parent !== base.fd) await closeFd(parent);
    } finally {
      await base.close();
    }
  }
}
