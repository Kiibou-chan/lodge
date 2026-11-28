import { expect, test } from "bun:test";
import { type FolderSettings, pickFolder, type RunnerConfig } from "#runner";

const SERVER = "https://lodge.example.org";
const config: RunnerConfig = {
  server: SERVER,
  machine: "m-abc234",
  token: `lodgem_${"a".repeat(52)}`,
  projects: { work: ["/srv/one", "/srv/two"], empty: [] },
  agents: {},
  limit: 2,
};
function settings(map: Record<string, { server: string; project: string } | null>): FolderSettings {
  return async (folder) => (Object.hasOwn(map, folder) ? (map[folder] ?? null) : null);
}
const good = { server: SERVER, project: "work" };
const none = (): boolean => false;

test("pick_folder_answers_the_first_free_matching_folder", async () => {
  expect(
    await pickFolder(config, "work", none, settings({ "/srv/one": good, "/srv/two": good })),
  ).toEqual({ kind: "folder", folder: "/srv/one" });
});
test("pick_folder_skips_a_busy_folder", async () => {
  const busy = (folder: string): boolean => folder === "/srv/one";
  expect(
    await pickFolder(config, "work", busy, settings({ "/srv/one": good, "/srv/two": good })),
  ).toEqual({ kind: "folder", folder: "/srv/two" });
});
test("pick_folder_refuses_busy_when_every_folder_is_busy", async () => {
  expect(
    await pickFolder(config, "work", () => true, settings({ "/srv/one": good, "/srv/two": good })),
  ).toEqual({ kind: "refused", reason: "busy" });
});
test.each([["other"], ["empty"], ["constructor"], ["__proto__"]])(
  "pick_folder_refuses_a_project_the_config_does_not_map %p",
  async (project) => {
    expect(await pickFolder(config, project, none, settings({}))).toEqual({
      kind: "refused",
      reason: "unknown-project",
    });
  },
);
test.each([
  ["no lodge toml", null],
  ["another server", { server: "https://other.example.org", project: "work" }],
  ["another project", { server: SERVER, project: "play" }],
])("pick_folder_refuses_a_folder_naming_something_else %p", async (_name, found) => {
  expect(
    await pickFolder(config, "work", none, settings({ "/srv/one": found, "/srv/two": found })),
  ).toEqual({ kind: "refused", reason: "folder-mismatch" });
});
test("pick_folder_takes_a_later_matching_folder_after_a_mismatch", async () => {
  expect(
    await pickFolder(config, "work", none, settings({ "/srv/one": null, "/srv/two": good })),
  ).toEqual({ kind: "folder", folder: "/srv/two" });
});
test("pick_folder_compares_server_urls_by_origin", async () => {
  expect(
    await pickFolder(
      config,
      "work",
      none,
      settings({ "/srv/one": { server: `${SERVER}/`, project: "work" } }),
    ),
  ).toEqual({ kind: "folder", folder: "/srv/one" });
});
test("pick_folder_never_reads_a_busy_folder_settings", async () => {
  const read: string[] = [];
  const busy = (folder: string): boolean => folder === "/srv/one";
  await pickFolder(config, "work", busy, async (folder) => {
    read.push(folder);
    return good;
  });
  expect(read).toEqual(["/srv/two"]);
});
