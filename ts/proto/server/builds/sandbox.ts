import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";

interface Mount {
  readonly from: string;
  readonly to: string;
  readonly writable?: boolean;
}

const SYSTEM = ["/usr", "/bin", "/sbin", "/lib", "/lib64"];
const inSystem = (folder: string) =>
  SYSTEM.some((root) => folder === root || folder.startsWith(`${root}/`));

// Folders of the server's PATH that hold tools outside the system folders, such as a Bun installed for one user.
export function toolFolders(
  path = process.env["PATH"] ?? "",
  exists: (folder: string) => boolean = existsSync,
) {
  const folders = path.split(":").filter((folder) => isAbsolute(folder) && !inSystem(folder));
  return [...new Set(folders)].filter(exists);
}

export function sandbox(
  cwd: string,
  argv: readonly string[],
  mounts: readonly Mount[],
  environment: Readonly<Record<string, string>> = {},
  shareNetwork = false,
  tools: readonly string[] = toolFolders(),
): string[] {
  return [
    "/usr/bin/bwrap",
    "--unshare-all",
    ...(shareNetwork ? ["--share-net"] : []),
    "--die-with-parent",
    "--clearenv",
    "--setenv",
    "PATH",
    [...tools, "/usr/bin", "/bin"].join(":"),
    "--setenv",
    "HOME",
    "/tmp",
    "--setenv",
    "NO_COLOR",
    "1",
    ...Object.entries(environment).flatMap(([key, value]) => ["--setenv", key, value]),
    "--ro-bind",
    "/usr",
    "/usr",
    "--symlink",
    "usr/bin",
    "/bin",
    "--symlink",
    "usr/lib",
    "/lib",
    "--symlink",
    "usr/lib64",
    "/lib64",
    "--proc",
    "/proc",
    "--dev",
    "/dev",
    "--tmpfs",
    "/tmp",
    ...tools.flatMap((folder) => ["--ro-bind", folder, folder]),
    ...mounts.flatMap(({ from, to, writable }) => [writable ? "--bind" : "--ro-bind", from, to]),
    "--chdir",
    cwd,
    "--",
    ...argv,
  ];
}
