import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeBytes } from "#git";

function folder(): string {
  return mkdtempSync(join(tmpdir(), "lodge-write-"));
}
test("write_bytes_creates_the_file_with_the_bytes", () => {
  const dir = folder();
  try {
    const bytes = Uint8Array.from({ length: 300 }, (_, i) => i % 256);
    writeBytes(join(dir, "copy.bin"), bytes);
    expect(new Uint8Array(readFileSync(join(dir, "copy.bin")))).toEqual(bytes);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("write_bytes_never_replaces_a_file_or_follows_a_link", () => {
  const dir = folder();
  try {
    const kept = join(dir, "kept.txt"),
      link = join(dir, "link.txt"),
      dangling = join(dir, "dangling.txt");
    writeFileSync(kept, "keep me");
    symlinkSync(kept, link);
    symlinkSync(join(dir, "nowhere.txt"), dangling);
    for (const path of [kept, link, dangling])
      expect(() => writeBytes(path, new Uint8Array([1]))).toThrow(
        expect.objectContaining({ code: "EEXIST" }),
      );
    expect(readFileSync(kept, "utf8")).toBe("keep me");
    expect(() => readFileSync(join(dir, "nowhere.txt"))).toThrow();
  } finally {
    rmSync(dir, { recursive: true });
  }
});
