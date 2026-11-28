import { writeFileSync } from "node:fs";

// A file is created, never replaced; a link at path counts as a file there.
export function writeBytes(path: string | null, bytes: Uint8Array): void {
  if (path === null) process.stdout.write(bytes);
  else writeFileSync(path, bytes, { flag: "wx" });
}
