import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { cloudSetup } from "#core";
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
test("add_project_maps_a_folder_and_says_it_runs_unattended_needs_a_restart_and_a_trust_for_the_cloud", async () => {
  const h = registeredHarness();
  const folder = scratch();
  expect(await runnerCommand(["add-project", "work", folder], h.io)).toBe(0);
  expect(readConfig(h.config).projects).toEqual({ work: [folder] });
  expect(h.asked).toEqual([folder]);
  expect(h.lines).toEqual([
    `out: added ${folder} for work`,
    "out: sessions started there run the folder's Claude Code settings and hooks unattended",
    "out: a running lodge runner serve reads its config once, so restart it to use this folder",
    "out: a cloud start here is refused as untrusted-folder until Claude Code trusts the folder: run claude here once and answer yes to its trust question",
    "out: a parent folder's trust does not carry to a repository inside it, and local sessions never ask",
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
// A session in one of two nested folders could write the other's .claude, .git, or .codex.
test("add_project_refuses_a_folder_that_is_inside_holds_or_is_a_mapped_one_by_real_path", async () => {
  const root = scratch();
  const sub = join(root, "sub");
  mkdirSync(sub);
  const link = join(scratch(), "link");
  symlinkSync(root, link);
  const rest =
    "; a session in one could write the other's .claude, .git, or .codex, so map folders apart";
  for (const [first, second, relation] of [
    [root, sub, `is inside ${root}`],
    [sub, root, `holds ${sub}`],
    [root, link, `is ${root}`],
  ] as const) {
    const h = registeredHarness();
    writeConfig(h.config, { ...readConfig(h.config), projects: { play: [first] } });
    expect(await runnerCommand(["add-project", "work", second], h.io)).toBe(2);
    expect(h.lines.at(-1)).toBe(
      `err: lodge runner add-project: ${second} ${relation}, mapped to play${rest}`,
    );
    expect(readConfig(h.config).projects).toEqual({ play: [first] });
    expect(h.asked).toEqual([]);
  }
});
test("add_project_refuses_a_folder_inside_the_runner_config_folder", async () => {
  const h = registeredHarness();
  const folder = join(dirname(h.config), "inside");
  mkdirSync(folder);
  expect(await runnerCommand(["add-project", "work", folder], h.io)).toBe(2);
  expect(h.lines.at(-1)).toBe(
    `err: lodge runner add-project: ${folder} is inside the runner's config folder ${dirname(h.config)}; map the folder the project is checked out in`,
  );
  expect(readConfig(h.config).projects).toEqual({});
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
function setupLines(hostname: string, port: string): string[] {
  const { steps, notes } = cloudSetup(hostname, port);
  return [
    ...steps.map((step, i) => `out: ${i + 1}. ${step}`),
    "out: ",
    ...notes.map((n) => `out: ${n}`),
  ];
}
test("cloud_setup_prints_numbered_steps_then_notes_for_this_server_and_no_secret", async () => {
  const h = registeredHarness();
  expect(await runnerCommand(["cloud-setup"], h.io)).toBe(0);
  expect(h.lines).toEqual(setupLines("lodge.example.org", ""));
  const text = h.lines.join("\n");
  for (const secret of [TOKEN, "lodgem_"]) expect(text).not.toContain(secret);
  expect(text).not.toMatch(/—/u);
});
test("cloud_setup_names_the_host_without_its_port_in_the_allowed_domains_step", async () => {
  const h = registeredHarness();
  writeConfig(h.config, { ...readConfig(h.config), server: "https://lodge.example.org:8443" });
  expect(await runnerCommand(["cloud-setup"], h.io)).toBe(0);
  expect(h.lines).toEqual(setupLines("lodge.example.org", "8443"));
  expect(h.lines.join("\n")).toContain("add lodge.example.org to the allowed domains");
  expect(h.lines.join("\n")).toContain("port 8443");
});
test("cloud_setup_warns_when_the_server_is_on_this_machine", async () => {
  const h = registeredHarness();
  writeConfig(h.config, { ...readConfig(h.config), server: "http://localhost:8080" });
  expect(await runnerCommand(["cloud-setup"], h.io)).toBe(0);
  expect(h.lines.slice(0, -1)).toEqual(setupLines("localhost", "8080"));
  expect(h.lines.at(-1)).toBe(
    "err: localhost is this machine; a cloud session reaches lodge only by a public name",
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
test("cloud_setup_steps_cover_what_the_cloud_session_needs_and_notes_say_the_rest", () => {
  const { steps, notes } = cloudSetup("lodge.example.org", "");
  const text = steps.join("\n");
  for (const part of [
    "lodge on its PATH",
    "lodge hook settings",
    ".lodge.toml",
    "allowed domains",
    "network secret",
    "not yet checked",
  ])
    expect(text).toContain(part);
  expect(notes.join("\n")).toContain("Claude Code session ID");
  expect(notes.join("\n")).toContain("lodge sets none of this itself");
  expect(cloudSetup("lodge.example.org", "").notes).toHaveLength(2);
});
