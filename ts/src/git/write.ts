import { writeFileSync } from "node:fs";

export function writeBytes(path: string | null, bytes: Uint8Array): void {
  if (path === null) process.stdout.write(bytes);
  else writeFileSync(path, bytes);
}
