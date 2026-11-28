import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cloudSetupSteps } from "#core";
import { readConfig, runnerCommand, writeConfig } from "#runner";
import { cleanup, harness, scratch, TOKEN } from "./runner-io.ts";

afterEach(cleanup);

const SERVER = "https://lodge.example.org";
function registeredHarness(
  settings: { readonly server: string; readonly project: string } | null = {
    server: SERVER,
    project: "work",
  },
) {
  const asked: string[] = [];
  const h = harness(undefined, async (folder) => {
    asked.push(folder);
    return settings;
  });
  writeConfig(h.config, {
    server: SERVER,
    machine: "m-abc234",
    token: TOKEN,
    projects: {},
    agents: { "claude-code": { executable: ["claude"], mode: "default" } },
    limit: 2,
  });
  return { ...h, asked };
}

test("help_lists_the_verbs", async () => {
  for (const argv of [["--help"], ["-h"], ["register", "--help"]]) {
    const h = harness();
    expect(await runnerCommand(argv, h.io)).toBe(0);
    const text = h.lines.join("\n");
    expect(text.startsWith("out: usage: lodge runner <verb>")).toBe(true);
    for (const verb of [
      "register <server-url>",
      "add-project <project> <folder>",
      "list",
      "cloud-setup",
      "serve",
    ])
      expect(h.lines.some((line) => line.startsWith(`out:   ${verb} `))).toBe(true);
  }
});
test("no_verb_or_an_unknown_verb_is_a_usage_error", async () => {
  for (const argv of [[], ["start"]]) {
    const h = harness();
    expect(await runnerCommand(argv, h.io)).toBe(2);
    expect(h.lines[0]).toBe("err: usage: lodge runner <verb>; see lodge runner --help");
  }
});
test("serve_takes_no_argument_and_without_a_config_says_to_register", async () => {
  const extra = harness();
  expect(await runnerCommand(["serve", "now"], extra.io)).toBe(2);
  expect(extra.lines).toEqual(["err: usage: lodge runner serve"]);
  const h = harness();
  expect(await runnerCommand(["serve"], h.io)).toBe(2);
  expect(h.lines).toEqual([
    `err: lodge runner serve: no runner config at ${h.config}; register this machine with lodge runner register <server-url>`,
  ]);
});
test("add_project_maps_a_folder_and_says_it_runs_unattended", async () => {
  const h = registeredHarness();
  const folder = scratch();
  expect(await runnerCommand(["add-project", "work", folder], h.io)).toBe(0);
  expect(readConfig(h.config).projects).toEqual({ work: [folder] });
  expect(h.asked).toEqual([folder]);
  expect(h.lines).toEqual([
    `out: added ${folder} for work`,
    "out: sessions started there run the folder's Claude Code settings and hooks unattended",
  ]);
  expect(await runnerCommand(["add-project", "work", `${folder}/`], h.io)).toBe(0);
  expect(readConfig(h.config).projects).toEqual({ work: [folder] });
  expect(h.lines.at(-1)).toBe(`out: ${folder} is already mapped to work`);
});
test("add_project_maps_a_project_named_like_an_object_property", async () => {
  const h = registeredHarness({ server: SERVER, project: "constructor" });
  const folder = scratch();
  expect(await runnerCommand(["add-project", "constructor", folder], h.io)).toBe(0);
  expect(readConfig(h.config).projects["constructor"]).toEqual([folder]);
});
test("add_project_adds_a_second_folder", async () => {
  const h = registeredHarness();
  const [a, b] = [scratch(), scratch()];
  await runnerCommand(["add-project", "work", a], h.io);
  await runnerCommand(["add-project", "work", b], h.io);
  expect(readConfig(h.config).projects).toEqual({ work: [a, b] });
});
test("add_project_refuses_what_is_not_a_folder", async () => {
  const h = registeredHarness();
  const dir = scratch();
  writeFileSync(join(dir, "file"), "");
  for (const folder of [join(dir, "file"), join(dir, "missing")]) {
    expect(await runnerCommand(["add-project", "work", folder], h.io)).toBe(2);
    expect(h.lines.at(-1)).toBe(
      `err: lodge runner add-project: ${folder} is not a folder; give the folder the project is checked out in`,
    );
  }
  expect(readConfig(h.config).projects).toEqual({});
});
test("add_project_refuses_a_relative_folder_and_a_bad_project", async () => {
  const h = registeredHarness();
  expect(await runnerCommand(["add-project", "work", "work"], h.io)).toBe(2);
  expect(h.lines.at(-1)).toBe("err: lodge runner add-project: give the folder as an absolute path");
  expect(await runnerCommand(["add-project", "Work", scratch()], h.io)).toBe(2);
  expect(h.lines.at(-1)).toBe(
    "err: lodge runner add-project: Work is not a project name; use lower-case letters, digits, and hyphens",
  );
});
test("add_project_refuses_a_folder_whose_settings_name_another_place", async () => {
  for (const [settings, said] of [
    [null, "names no lodge server; add [server] with url and project to its .lodge.toml"],
    [
      { server: "https://other.example.org", project: "work" },
      `names https://other.example.org, project work, and this runner serves ${SERVER}, project work`,
    ],
    [
      { server: SERVER, project: "play" },
      `names ${SERVER}, project play, and this runner serves ${SERVER}, project work`,
    ],
  ] as const) {
    const h = registeredHarness(settings);
    const folder = scratch();
    expect(await runnerCommand(["add-project", "work", folder], h.io)).toBe(2);
    expect(h.lines.at(-1)).toBe(`err: lodge runner add-project: ${folder} ${said}`);
    expect(readConfig(h.config).projects).toEqual({});
  }
});
test("add_project_before_register_says_to_register", async () => {
  const h = harness();
  const folder = scratch();
  expect(await runnerCommand(["add-project", "work", folder], h.io)).toBe(2);
  expect(h.lines).toEqual([
    `err: lodge runner add-project: no runner config at ${h.config}; register this machine with lodge runner register <server-url>`,
  ]);
});
test("list_prints_server_machine_projects_and_agents_never_the_token", async () => {
  const h = registeredHarness();
  const folder = scratch();
  await runnerCommand(["add-project", "work", folder], h.io);
  h.lines.length = 0;
  expect(await runnerCommand(["list"], h.io)).toBe(0);
  expect(h.lines.some((line) => line.includes(TOKEN))).toBe(false);
  expect(h.lines).toEqual([
    `out: server ${SERVER}`,
    "out: machine m-abc234",
    "out: session limit 2",
    `out: project work: ${folder}`,
    "out: agent claude-code: mode default, runs claude",
  ]);
});
test("list_says_when_nothing_is_mapped", async () => {
  const h = registeredHarness();
  writeConfig(h.config, { ...readConfig(h.config), agents: {} });
  expect(await runnerCommand(["list"], h.io)).toBe(0);
  expect(h.lines.slice(3)).toEqual([
    "out: no projects; map one with lodge runner add-project <project> <folder>",
    "out: no agents; add one under agents in the config",
  ]);
});
test("list_refuses_an_open_config", async () => {
  const h = registeredHarness();
  chmodSync(h.config, 0o640);
  expect(await runnerCommand(["list"], h.io)).toBe(2);
  expect(h.lines.at(-1)).toBe(
    `err: lodge runner list: ${h.config} can be read or written by other users; run chmod 600 ${h.config}`,
  );
});
test("config_lives_under_the_home_config_without_xdg", async () => {
  const h = harness();
  const io = { ...h.io, env: {} };
  mkdirSync(join(h.home, ".config"));
  expect(await runnerCommand(["register", SERVER], io)).toBe(0);
  expect(readConfig(join(h.home, ".config", "lodge", "runner.json")).machine).toBe("m-abc234");
});
test("cloud_setup_prints_the_steps_for_this_server_and_no_secret", async () => {
  const h = registeredHarness();
  expect(await runnerCommand(["cloud-setup"], h.io)).toBe(0);
  expect(h.lines).toEqual(cloudSetupSteps("lodge.example.org").map((line) => `out: ${line}`));
  expect(h.lines.join("\n")).not.toContain(TOKEN);
  expect(h.lines.join("\n")).not.toContain("lodgem_");
  expect(h.lines.join("\n")).not.toMatch(/—/u);
});
test("cloud_setup_warns_when_the_server_is_on_this_machine", async () => {
  const h = registeredHarness();
  writeConfig(h.config, { ...readConfig(h.config), server: "http://localhost:8080" });
  expect(await runnerCommand(["cloud-setup"], h.io)).toBe(0);
  expect(h.lines.slice(0, -1)).toEqual(
    cloudSetupSteps("localhost:8080").map((line) => `out: ${line}`),
  );
  expect(h.lines.at(-1)).toBe(
    "err: localhost:8080 is this machine; a cloud session reaches lodge only by a public name",
  );
});
test("cloud_setup_takes_no_argument_and_without_a_config_says_to_register", async () => {
  const extra = registeredHarness();
  expect(await runnerCommand(["cloud-setup", "x"], extra.io)).toBe(2);
  expect(extra.lines).toEqual(["err: usage: lodge runner cloud-setup"]);
  const h = harness();
  expect(await runnerCommand(["cloud-setup"], h.io)).toBe(2);
  expect(h.lines[0]).toStartWith("err: lodge runner cloud-setup: no runner config at");
});
test("cloud_setup_steps_name_the_allowed_domain_and_the_network_secret", () => {
  const steps = cloudSetupSteps("lodge.example.org").join("\n");
  for (const part of ["allowed domains", "network secret", "lodge.example.org", "sets neither"])
    expect(steps).toContain(part);
});
