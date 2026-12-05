import { expect, test } from "bun:test";
import {
  approvedCommand,
  buildPermissions,
  permittedCommand,
  sandboxOn,
} from "../../server/builds/approved.ts";
import { checkSandbox } from "../../server/builds/gitProcess.ts";
import { settingDesk } from "../../server/settings/desk.ts";

test("waits for the exact command, honours approval and revocation, and inherits build settings", async () => {
  const project = "garden-permissions";
  const lift = settingDesk({
    kept: { values: {}, areas: {} },
    save: async () => {},
    events: () => [],
    fallback: () => null,
  });
  const command = "bun test --max-concurrency=1";
  const expected = ["bun", "test", "--max-concurrency=1"];
  const first = permittedCommand(project, command);
  const request = buildPermissions(project)[0];
  expect(request).toMatchObject({ text: command, kind: "command" });
  expect(approvedCommand(project, "tests", command)).toBeNull();
  await lift.answer("build-permission-answer", { project, id: request?.id, answer: "once" });
  expect(await first).toEqual(expected);
  expect(approvedCommand(project, "tests", command)).toBeNull();

  const second = permittedCommand(project, command);
  await lift.answer("build-permission-answer", {
    project,
    id: buildPermissions(project)[0]?.id,
    answer: "always",
  });
  expect(await second).toEqual(expected);
  expect(approvedCommand(project, "tests", command)).toEqual(expected);
  expect(approvedCommand(project, "tests", "bun test")).toBeNull();
  await lift.answer("build-permission-revoke", { project, kind: "command", text: command });
  expect(approvedCommand(project, "tests", command)).toBeNull();

  await lift.answer("setting-set", { key: "build.commands", value: "all" });
  expect(await permittedCommand(project, command)).toEqual(expected);
  await lift.answer("setting-set", { project, key: "build.commands", value: "ask" });
  expect(approvedCommand(project, "tests", command)).toBeNull();
  expect(sandboxOn(project)).toBe(true);
  await lift.answer("setting-set", { project, key: "build.sandbox", value: "off" });
  expect(sandboxOn(project)).toBe(false);
  expect(sandboxOn("shelf-permissions")).toBe(true);
});

test("offers to turn off a sandbox that cannot start", async () => {
  const project = "shelf-sandbox";
  const lift = settingDesk({
    kept: { values: {}, areas: {} },
    save: async () => {},
    events: () => [],
    fallback: () => null,
  });
  const called = Promise.withResolvers<void>();
  const check = checkSandbox(project, "/seed-shelf", undefined, false, async () => {
    called.resolve();
    return { code: 1, out: "", err: "Bubblewrap could not start." };
  });
  await called.promise;
  await Promise.resolve();
  await Promise.resolve();
  expect(buildPermissions(project)[0]).toMatchObject({ kind: "sandbox" });
  await lift.answer("build-permission-answer", {
    project,
    id: buildPermissions(project)[0]?.id,
    answer: "disable",
  });
  await check;
  expect(sandboxOn(project)).toBe(false);
  expect(sandboxOn("seeds-sandbox")).toBe(true);
});

test("keeps the sandbox on and fails the command that asked", async () => {
  const project = "seeds-keep";
  const saved: string[] = [];
  const lift = settingDesk({
    kept: { values: {}, areas: {} },
    save: async () => {
      saved.push("saved");
    },
    events: () => [],
    fallback: () => null,
  });
  const called = Promise.withResolvers<void>();
  const check = checkSandbox(project, "/seed-shelf", undefined, false, async () => {
    called.resolve();
    return { code: 1, out: "", err: "Bubblewrap could not start." };
  });
  const failed = check.catch((error: unknown) => error);
  await called.promise;
  await Promise.resolve();
  await Promise.resolve();
  await lift.answer("build-permission-answer", {
    project,
    id: buildPermissions(project)[0]?.id,
    answer: "keep",
  });
  expect(await failed).toMatchObject({
    message:
      "The sandbox could not start, and you kept it on. Install Bubblewrap, or switch the sandbox off in Settings.",
  });
  expect(sandboxOn(project)).toBe(true);
  expect(saved).toEqual([]);
  expect(buildPermissions(project)).toEqual([]);
});
