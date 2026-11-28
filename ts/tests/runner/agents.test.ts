import { expect, test } from "bun:test";
import {
  absoluteRule,
  DENIED_WRITES,
  deniedTools,
  LOCAL_AGENTS,
  lodgeLine,
  Refused,
  type Spawner,
  sessionEnv,
} from "#runner";

const refusing: Spawner = {
  pipe: () => {
    throw new Error("spawned");
  },
  terminal: () => {
    throw new Error("spawned");
  },
};
const START = {
  executable: ["/usr/bin/false"],
  folder: "/srv/example/work",
  prompt: "lodge: a start",
  session: "r-aaaaaa",
  token: "lodge_sessiontoken",
  mode: "default",
  configFolder: "/srv/example/config/lodge",
  claudeFolder: "/srv/example/home/.claude",
};

test("denied_writes_are_the_paths_that_widen_the_next_session", () => {
  expect(DENIED_WRITES).toEqual([".claude/**", ".git/**", ".lodge.toml", ".codex/**", ".mcp.json"]);
});
test("denied_tools_cover_the_workspace_the_config_and_the_claude_folder", () => {
  expect(deniedTools("/srv/example/config/lodge", "/srv/example/home/.claude/")).toEqual([
    "Edit(.claude/**)",
    "Write(.claude/**)",
    "Edit(.git/**)",
    "Write(.git/**)",
    "Edit(.lodge.toml)",
    "Write(.lodge.toml)",
    "Edit(.codex/**)",
    "Write(.codex/**)",
    "Edit(.mcp.json)",
    "Write(.mcp.json)",
    "Edit(//srv/example/config/lodge/**)",
    "Write(//srv/example/config/lodge/**)",
    "Read(//srv/example/config/lodge/**)",
    "Edit(//srv/example/home/.claude/**)",
    "Write(//srv/example/home/.claude/**)",
  ]);
});
test("absolute_rule_is_the_path_behind_two_slashes", () => {
  expect(absoluteRule("/srv/example/config")).toBe("//srv/example/config");
  expect(absoluteRule("/srv/example/config/")).toBe("//srv/example/config");
});
test.each(["srv/example", "", "./x", "~/x", "/srv/../etc", "/srv/x)", "/srv/x\n"])(
  "absolute_rule_refuses_a_path_that_is_not_plain_and_absolute %p",
  (path) => {
    expect(() => absoluteRule(path)).toThrow("absolute");
  },
);
test("session_env_replaces_the_runners_own_lodge_variables", () => {
  const env = sessionEnv(
    {
      HOME: "/srv/example/home",
      PATH: "/usr/bin",
      LODGE_TOKEN: "runner token",
      LODGE_SESSION: "r-bbbbbb",
      LODGE_SERVER: "https://elsewhere.example",
      UNSET: undefined,
    },
    "r-aaaaaa",
    "lodge_sessiontoken",
  );
  expect(env).toEqual({
    HOME: "/srv/example/home",
    PATH: "/usr/bin",
    LODGE_SESSION: "r-aaaaaa",
    LODGE_TOKEN: "lodge_sessiontoken",
  });
});
test("lodge_lines_are_fixed_and_name_the_session_and_task", () => {
  const start = lodgeLine("r-aaaaaa", "k-aaaaaa", "start");
  const message = lodgeLine("r-aaaaaa", "k-aaaaaa", "message");
  for (const line of [start, message]) {
    expect(line).toContain("r-aaaaaa");
    expect(line).toContain("k-aaaaaa");
    expect(line).not.toContain("\n");
    expect(line.startsWith("lodge")).toBe(true);
  }
  expect(start).not.toBe(message);
});
test.each([
  ["-r-aaaaaa", "k-aaaaaa"],
  ["r-aaaaaa", "--k"],
  ["k-aaaaaa", "k-aaaaaa"],
  ["r-aaaaaa", "r-aaaaaa"],
  ["r-aaaaaa\nx", "k-aaaaaa"],
])("lodge_line_refuses_a_malformed_id %p %p", (session, task) => {
  expect(() => lodgeLine(session, task, "start")).toThrow("malformed");
});
test("codex_is_off_until_its_slice", () => {
  const start = { ...START, mode: "read-only" };
  expect(() => LOCAL_AGENTS.codex(refusing, start, {})).toThrow(new Refused("agent-off"));
});
test.each(["bypassPermissions", "plan", "", "read-only", "acceptEdits "])(
  "claude_code_refuses_a_mode_outside_modes_before_spawning %p",
  (mode) => {
    expect(() => LOCAL_AGENTS["claude-code"](refusing, { ...START, mode }, {})).toThrow(
      new Refused("mode-off"),
    );
  },
);
test("refused_carries_its_reason", () => {
  expect(new Refused("mode-off").reason).toBe("mode-off");
});
