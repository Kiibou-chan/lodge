import { describe, expect, test } from "bun:test";
import { sandbox, toolFolders } from "../../server/builds/sandbox.ts";

describe("build command sandbox", () => {
  test("clears the environment, isolates the network, and keeps command arguments separate", () => {
    const argv = ["bun", "test", "./tests/draft cases.test.ts"];
    const command = sandbox("/work", argv, [{ from: "/seed-shelf", to: "/work", writable: true }]);
    expect(command).toContain("--clearenv");
    expect(command).toContain("--unshare-all");
    expect(command).not.toContain("--share-net");
    expect(command.slice(command.indexOf("--bind"), command.indexOf("--bind") + 3)).toEqual([
      "--bind",
      "/seed-shelf",
      "/work",
    ]);
    expect(command.slice(command.indexOf("--") + 1)).toEqual(argv);
  });
});

test("shares the browser network for Start and binds the worktree", () => {
  const argv = ["/bin/sh", "-c", "bun run preview"];
  const command = sandbox(
    "/work",
    argv,
    [{ from: "/seed-shelf", to: "/work", writable: true }],
    {},
    true,
  );
  expect(command).toContain("--share-net");
  expect(command.slice(command.indexOf("--bind"), command.indexOf("--bind") + 3)).toEqual([
    "--bind",
    "/seed-shelf",
    "/work",
  ]);
  expect(command.slice(command.indexOf("--") + 1)).toEqual(argv);
});

describe("tools outside the system folders", () => {
  const exists = (folder: string) => folder !== "/gone/bin";

  test("keeps the folders of the path that exist and lie outside the system folders", () => {
    const path =
      "/home/mira/.bun/bin:/usr/local/bin:/usr/bin:/bin:relative/bin:/gone/bin::/home/mira/.bun/bin";
    expect(toolFolders(path, exists)).toEqual(["/home/mira/.bun/bin"]);
  });

  test("mounts each tool folder read-only and puts it on the path ahead of the system folders", () => {
    const command = sandbox("/work", ["bun", "test"], [], {}, false, ["/home/mira/.bun/bin"]);
    const mount = command.indexOf("/home/mira/.bun/bin");
    expect(command.slice(mount - 1, mount + 2)).toEqual([
      "--ro-bind",
      "/home/mira/.bun/bin",
      "/home/mira/.bun/bin",
    ]);
    expect(command[command.indexOf("PATH") + 1]).toBe("/home/mira/.bun/bin:/usr/bin:/bin");
  });
});
