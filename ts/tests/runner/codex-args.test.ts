import { expect, test } from "bun:test";
import { MODES } from "#core";
import {
  CODEX_THREAD,
  codexAgent,
  codexArgs,
  codexRuns,
  LOCAL_AGENTS,
  type LocalAgent,
  Refused,
  type Spawner,
} from "#runner";

const THREAD = "0199a213-81c0-7800-8aa1-bbab2a035a53";
const START = {
  executable: ["/opt/example/codex"],
  folder: "/srv/example/work",
  prompt: "lodge: a start",
  session: "r-cccccc",
  token: "lodge_sessiontoken",
  mode: "read-only",
  configFolder: "/srv/example/config/lodge",
  claudeFolder: "/srv/example/home/.claude",
};
const FIRST = ["exec", "--json", "--sandbox", "read-only", "-"];
const LATER = ["exec", "resume", THREAD, "--json", "--sandbox", "read-only", "-"];
const WIDENING = [
  "danger-full-access",
  "workspace-write",
  "--dangerously-bypass-approvals-and-sandbox",
  "--yolo",
  "--full-auto",
  "--ask-for-approval",
  "-c",
  "--config",
];
const refusing: Spawner = {
  pipe: () => {
    throw new Error("spawned");
  },
  terminal: () => {
    throw new Error("spawned");
  },
};

test("the_codex_row_is_the_codex_agent", () => {
  const agent: LocalAgent = LOCAL_AGENTS.codex;
  expect(agent).toBe(codexAgent);
});
test("the_first_turn_and_a_later_turn_have_exactly_the_recorded_arguments", () => {
  expect(codexArgs("read-only", null)).toEqual(FIRST);
  expect(codexArgs("read-only", THREAD)).toEqual(LATER);
});
test("every_list_the_module_builds_passes_the_sandbox_and_nothing_that_widens_it", () => {
  for (const thread of [null, THREAD]) {
    const argv = codexArgs("read-only", thread);
    expect(argv[argv.indexOf("--sandbox") + 1]).toBe("read-only");
    for (const word of WIDENING) expect(argv).not.toContain(word);
  }
});
test.each([
  "workspace-write",
  "danger-full-access",
  "--dangerously-bypass-approvals-and-sandbox",
  "",
  "read-only ",
  "default",
  "toString",
  "__proto__",
])("a_mode_other_than_read_only_is_refused %p", (mode) => {
  expect(() => codexArgs(mode, null)).toThrow(new Refused("mode-off"));
  expect(() => LOCAL_AGENTS.codex(refusing, { ...START, mode }, {})).toThrow(
    new Refused("mode-off"),
  );
});
test("the_daemon_offers_codex_in_exactly_the_modes_codex_args_passes", () => {
  for (const mode of [...MODES.codex, "default", "__proto__"]) {
    let passes = true;
    try {
      codexArgs(mode, null);
    } catch {
      passes = false;
    }
    expect(codexRuns(mode)).toBe(passes);
  }
  expect(codexRuns("read-only")).toBe(true);
});
test.each([
  `-${THREAD.slice(1)}`,
  "-".repeat(36),
  `${THREAD}\n`,
  `\n${THREAD}`,
  THREAD.toUpperCase(),
  `${THREAD} --yolo`,
  "--last",
  "",
])("a_thread_id_of_another_shape_is_refused %p", (thread) => {
  expect(CODEX_THREAD.test(thread)).toBe(false);
  expect(() => codexArgs("read-only", thread)).toThrow(new Refused("malformed"));
});
