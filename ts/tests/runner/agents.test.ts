import { expect, test } from "bun:test";
import { RUNNER_ENDS } from "#core";
import {
  absoluteRule,
  DENIED_WRITES,
  deniedTools,
  failureText,
  LINE_LIMIT,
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
// Claude Code 2.1.332 matches no file check against a Write(path) rule; an Edit(path) rule stops
// Write, Edit, and a cp or mv into the path, and a Read(path) rule stops Read.
// A path rule with a slash inside is anchored to the session's folder, so each also has its form at
// any depth: a nested repository's `.claude/` is denied too.
test("denied_tools_cover_the_workspace_at_any_depth_the_config_and_the_claude_folder", () => {
  expect(deniedTools("/srv/example/config/lodge", "/srv/example/home/.claude/")).toEqual([
    "Edit(.claude/**)",
    "Edit(**/.claude/**)",
    "Edit(.git/**)",
    "Edit(**/.git/**)",
    "Edit(.lodge.toml)",
    "Edit(**/.lodge.toml)",
    "Edit(.codex/**)",
    "Edit(**/.codex/**)",
    "Edit(.mcp.json)",
    "Edit(**/.mcp.json)",
    "Edit(//srv/example/config/lodge/**)",
    "Read(//srv/example/config/lodge/**)",
    "Edit(//srv/example/home/.claude/**)",
  ]);
});
test("no_denied_tool_is_a_write_rule_which_the_real_binary_ignores", () => {
  for (const rule of deniedTools("/srv/example/config/lodge", "/srv/example/home/.claude"))
    expect(rule).toMatch(/^(?:Edit|Read)\(/u);
});
test("absolute_rule_is_the_path_behind_two_slashes", () => {
  expect(absoluteRule("/srv/example/config")).toBe("//srv/example/config");
  expect(absoluteRule("/srv/example/config/")).toBe("//srv/example/config");
});
test.each(["srv/example", "", "./x", "~/x", "/srv/../etc", "/srv/./x", "/"])(
  "absolute_rule_refuses_a_path_that_is_not_absolute %p",
  (path) => {
    expect(() => absoluteRule(path)).toThrow(
      "a permission rule needs an absolute folder path without . or .. parts",
    );
  },
);
test.each([
  ["/srv/My Config/lodge", "white space"],
  ["/srv/ x ", "white space"],
  ["/srv/a\tb", "white space"],
  [`/srv/a${String.fromCharCode(0x2028)}b`, "white space"],
  [`/srv/a${String.fromCharCode(0xa0)}b`, "white space"],
  ["/srv/a,b", "a comma"],
  ["/srv/{a}", "a brace"],
  ["/srv/a}", "a brace"],
  ["/srv/[a]", "a bracket"],
  ["/srv/x)", "a parenthesis"],
  ["/srv/(x", "a parenthesis"],
  ["/srv/*", "an asterisk"],
  ["/srv/a?", "a question mark"],
  ["/srv/a'b", "a quote"],
  ['/srv/a"b', "a quote"],
  ["/srv/a`b", "a quote"],
  ["/srv/a\\b", "a backslash"],
  ["/srv/x\n", "a control character"],
  [`/srv/x${String.fromCharCode(0x7f)}`, "a control character"],
])("absolute_rule_refuses_a_path_holding_a_character_it_cannot_carry %p", (path, name) => {
  expect(() => absoluteRule(path)).toThrow(
    `a permission rule cannot carry a folder path holding ${name}; rename the folder or check the rule by hand`,
  );
});
test("absolute_rule_names_no_path_in_its_refusal", () => {
  expect(() => absoluteRule("/srv/secretname,x")).not.toThrow("secretname");
});
test("session_env_drops_what_points_git_or_claude_code_at_the_runners_own_state", () => {
  const env = sessionEnv(
    {
      PATH: "/usr/bin",
      GIT_DIR: "/srv/example/runner/.git",
      GIT_WORK_TREE: "/srv/example/runner",
      GIT_INDEX_FILE: "/srv/example/runner/.git/index",
      CLAUDECODE: "1",
    },
    "r-aaaaaa",
    "lodge_sessiontoken",
  );
  expect(Object.keys(env).sort()).toEqual(["LODGE_SESSION", "LODGE_TOKEN", "PATH"]);
});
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
test("failure_text_hides_the_token_token_shapes_and_hidden_characters", () => {
  const raw =
    "\u001b[31merror:\u001b[0m bad\tthing\nLODGE_TOKEN=lodge_sessiontoken and lodge_AbC-dE_fGhIjKlMnOp and lodgem_0a1b2c3d4e5f\u202e end\n";
  expect(failureText(raw, "lodge_sessiontoken")).toBe(
    "error: bad thing LODGE_TOKEN=[token] and [token] and [token] end",
  );
});
test("failure_text_without_the_token_still_hides_every_token_shape", () => {
  const raw = "LODGE_TOKEN=lodge_AbC-dE_fGhIjKlMnOp, machine lodgem_0a1b2c3d4e5f, parent null\n";
  expect(failureText(raw, null)).toBe("LODGE_TOKEN=[token], machine [token], parent null");
});
test("failure_text_of_an_empty_standard_error_is_none", () => {
  expect(failureText(" \n", "lodge_sessiontoken")).toBeNull();
});
test("the_cut_off_sentence_names_the_line_limit", () => {
  expect(RUNNER_ENDS["cut-off"]).toContain(` ${LINE_LIMIT / 1024 / 1024} MiB`);
});
