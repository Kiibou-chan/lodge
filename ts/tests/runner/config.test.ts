import { expect, test } from "bun:test";
import { configPath, parseConfig, RunnerError } from "#runner";

const TOKEN = `lodgem_${"a".repeat(52)}`;
const base = {
  server: "https://lodge.example.org",
  machine: "m-abc234",
  token: TOKEN,
  projects: { work: ["/srv/work"] },
  agents: { "claude-code": { executable: ["claude"], mode: "default" } },
  limit: 2,
};
function text(changes: Record<string, unknown>, drop: readonly string[] = []): string {
  const value: Record<string, unknown> = { ...base, ...changes };
  for (const key of drop) delete value[key];
  return JSON.stringify(value);
}
function refusal(input: string, message: string): void {
  let thrown: unknown;
  try {
    parseConfig(input);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(RunnerError);
  const said = (thrown as Error).message;
  expect(said).toBe(message);
  expect(said.includes(TOKEN)).toBe(false);
}

test("parse_config_reads_a_whole_config", () => {
  expect(parseConfig(text({}))).toEqual(base);
});
test("parse_config_defaults_projects_agents_and_limit", () => {
  expect(parseConfig(text({}, ["projects", "agents", "limit"]))).toEqual({
    ...base,
    projects: {},
    agents: {},
    limit: 2,
  });
});
test("parse_config_normalises_the_server_url", () => {
  expect(parseConfig(text({ server: "http://127.0.0.1:8787/" })).server).toBe(
    "http://127.0.0.1:8787",
  );
});
test.each(["http://lodge.example.org", "http://127.0.0.2", "https://host/path", "ftp://host", 7])(
  "parse_config_refuses_the_server %p",
  (server) =>
    refusal(
      text({ server }),
      "runner.json: server must be an https URL, or an http URL on this machine",
    ),
);
test("parse_config_refuses_an_unknown_key", () => {
  refusal(text({ folder: "/x" }), "runner.json: unknown key folder");
});
test.each(["server", "machine", "token"])("parse_config_refuses_a_missing %p", (key) => {
  refusal(text({}, [key]), `runner.json: missing ${key}`);
});
test("parse_config_refuses_text_that_is_not_a_json_object", () => {
  refusal("{", "runner.json: not JSON");
  refusal("[]", "runner.json: not a JSON object");
});
test.each(["m-ABC234", "k-abc234", "", 7])("parse_config_refuses_the_machine %p", (machine) =>
  refusal(text({ machine }), "runner.json: machine must be an m- ID"),
);
test.each([`x${TOKEN}`, "lodgem_", `${TOKEN}\n`, "lodge_abc", 7])(
  "parse_config_refuses_the_token_without_naming_it %#",
  (token) => refusal(text({ token }), "runner.json: token must be a machine token, lodgem_…"),
);
test("parse_config_refuses_a_relative_folder", () => {
  refusal(
    text({ projects: { work: ["srv/work"] } }),
    "runner.json: projects.work[0] must be an absolute folder",
  );
  refusal(
    text({ projects: { work: ["/srv/a", ""] } }),
    "runner.json: projects.work[1] must be an absolute folder",
  );
});
test("parse_config_reads_one_folder_written_two_ways_as_one_folder", () => {
  expect(
    parseConfig(
      text({ projects: { work: ["/srv/one/", "/srv/one", "/srv/x/../one", "/srv/two"] } }),
    ).projects,
  ).toEqual({ work: ["/srv/one", "/srv/two"] });
});
test("parse_config_refuses_a_bad_project", () => {
  refusal(text({ projects: { Work: ["/x"] } }), "runner.json: projects.Work is not a project name");
  refusal(
    text({ projects: { work: "/x" } }),
    "runner.json: projects.work must be a list of folders",
  );
  refusal(text({ projects: [] }), "runner.json: projects must be an object");
});
test.each([
  [
    { "claude-code": { executable: ["claude"], mode: "bypassPermissions" } },
    "agents.claude-code.mode must be one of default, acceptEdits",
  ],
  [
    { codex: { executable: ["codex"], mode: "danger-full-access" } },
    "agents.codex.mode must be one of read-only, workspace-write",
  ],
  [{ cloud: { executable: ["claude"], mode: "default" } }, 'agents.cloud.mode must be ""'],
  [{ shell: { executable: ["sh"], mode: "" } }, "agents.shell is not an agent kind"],
  [
    { "claude-code": { executable: [], mode: "default" } },
    "agents.claude-code.executable must be a non-empty list of non-empty texts",
  ],
  [
    { "claude-code": { executable: [""], mode: "default" } },
    "agents.claude-code.executable must be a non-empty list of non-empty texts",
  ],
  [
    { "claude-code": { executable: "claude", mode: "default" } },
    "agents.claude-code.executable must be a non-empty list of non-empty texts",
  ],
  [{ "claude-code": { executable: ["claude"] } }, "agents.claude-code: missing mode"],
  [
    { "claude-code": { executable: ["claude"], mode: "default", args: [] } },
    "agents.claude-code: unknown key args",
  ],
  [{ "claude-code": "claude" }, "agents.claude-code must be an object"],
  [
    {
      "claude-code": { executable: ["claude", "--dangerously-skip-permissions"], mode: "default" },
    },
    "agents.claude-code.executable may not hold flags; the runner passes them",
  ],
  [
    { codex: { executable: ["codex", "-s", "danger-full-access"], mode: "read-only" } },
    "agents.codex.executable may not hold flags; the runner passes them",
  ],
] as const)("parse_config_refuses_the_agent %p", (agents, message) =>
  refusal(text({ agents }), `runner.json: ${message}`),
);
test("parse_config_accepts_each_mode_in_modes", () => {
  const agents = {
    "claude-code": { executable: ["claude"], mode: "acceptEdits" },
    codex: { executable: ["/usr/bin/codex"], mode: "read-only" },
    cloud: { executable: ["claude"], mode: "" },
  };
  expect(parseConfig(text({ agents })).agents).toEqual(agents);
});
test("parse_config_accepts_an_interpreter_and_a_script", () => {
  const agents = {
    "claude-code": { executable: ["/usr/bin/bun", "/srv/fake-claude.ts"], mode: "default" },
  };
  expect(parseConfig(text({ agents })).agents).toEqual(agents);
});
test("parse_config_lookups_by_a_name_never_reach_the_object_prototype", () => {
  const config = parseConfig(text({}));
  expect(config.projects["constructor"]).toBeUndefined();
  expect(config.projects["toString"]).toBeUndefined();
  expect((config.agents as Record<string, unknown>)["constructor"]).toBeUndefined();
});
test.each([0, -1, 1.5, "2", 65])("parse_config_refuses_the_limit %p", (limit) =>
  refusal(text({ limit }), "runner.json: limit must be a whole number from 1 to 64"),
);
test("config_path_follows_xdg_config_home", () => {
  expect(configPath({ XDG_CONFIG_HOME: "/x/config" }, "/home/someone")).toBe(
    "/x/config/lodge/runner.json",
  );
});
test.each([{}, { XDG_CONFIG_HOME: "" }, { XDG_CONFIG_HOME: "relative/config" }])(
  "config_path_falls_back_to_the_home_config %p",
  (env) => {
    expect(configPath(env, "/home/someone")).toBe("/home/someone/.config/lodge/runner.json");
  },
);
