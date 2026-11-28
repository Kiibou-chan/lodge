import { afterEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { readConfig, runnerCommand, writeConfig } from "#runner";
import { answer, CLAUDE, CODE, cleanup, harness, registered, TOKEN } from "./runner-io.ts";

afterEach(cleanup);

test("register_sends_exactly_the_code_and_stores_the_token", async () => {
  const h = harness();
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(0);
  expect(h.requests.length).toBe(1);
  const [request] = h.requests;
  if (request === undefined) throw new Error("no request");
  expect(request.url).toBe("https://lodge.example.org/api/v1/machine-register");
  expect(request.method).toBe("POST");
  expect(request.redirect).toBe("error");
  expect(request.headers.get("Authorization")).toBeNull();
  expect(request.headers.get("Cookie")).toBeNull();
  expect(await request.json()).toEqual({ code: CODE });
  const config = readConfig(h.config);
  expect(config.token === TOKEN).toBe(true);
  expect(config.machine).toBe("m-abc234");
  expect(config.server).toBe("https://lodge.example.org");
  expect(config.agents).toEqual({ "claude-code": { executable: [CLAUDE], mode: "default" } });
  expect(config.projects).toEqual({});
  expect(config.limit).toBe(2);
  expect(h.lines.some((line) => line.includes(TOKEN))).toBe(false);
  expect(h.lines).toEqual([
    "out: registered this machine as m-abc234 with https://lodge.example.org",
    `out: its config is ${h.config}`,
    "out: map a project to a folder with lodge runner add-project <project> <folder>",
  ]);
});
test("register_keeps_the_projects_agents_and_limit_of_an_earlier_config", async () => {
  const h = harness();
  await runnerCommand(["register", "https://lodge.example.org"], h.io);
  const first = readConfig(h.config);
  writeConfig(h.config, { ...first, projects: { work: [h.home] }, limit: 3, agents: {} });
  expect(await runnerCommand(["register", "http://127.0.0.1:8787"], h.io)).toBe(0);
  const second = readConfig(h.config);
  expect(second.server).toBe("http://127.0.0.1:8787");
  expect(second.projects).toEqual({ work: [h.home] });
  expect(second.agents).toEqual({});
  expect(second.limit).toBe(3);
});
test.each(["http://lodge.example.org", "http://127.0.0.2:80", "https://host/path", "lodge"])(
  "register_refuses_the_url %p",
  async (url) => {
    const h = harness();
    expect(await runnerCommand(["register", url], h.io)).toBe(2);
    expect(h.requests.length).toBe(0);
    expect(existsSync(h.config)).toBe(false);
    expect(h.lines).toEqual([
      "err: lodge runner register: the server URL must be https, or http on this machine (localhost, 127.0.0.1, or [::1]), with no path",
    ]);
  },
);
test("register_refuses_a_redirect", async () => {
  const h = harness((request) => {
    if (request.redirect === "error") throw new TypeError("unexpected redirect");
    return registered();
  });
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(existsSync(h.config)).toBe(false);
  expect(h.lines).toEqual([
    "err: lodge runner register: cannot reach https://lodge.example.org: unexpected redirect",
  ]);
});
test("register_refuses_a_redirect_answer", async () => {
  const h = harness(
    () => new Response(null, { status: 302, headers: { Location: "https://elsewhere.example" } }),
  );
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(existsSync(h.config)).toBe(false);
  expect(h.lines).toEqual([
    "err: lodge runner register: https://lodge.example.org does not answer as a lodge server; check the server URL on the lodge page",
  ]);
});
test("register_names_both_versions_on_a_mismatch", async () => {
  const h = harness(() => answer({ result: {} }, 200, "1.0.0"));
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(existsSync(h.config)).toBe(false);
  expect(h.lines).toEqual([
    "err: lodge runner register: the server at https://lodge.example.org runs lodge 1.0.0 and this runner is lodge 9.9.9; use the same version",
  ]);
});
test("register_says_the_server_refusal_in_one_line", async () => {
  const h = harness(() =>
    answer(
      { error: { kind: "unauthorised", message: "the machine code is wrong,\nspent, or expired" } },
      401,
    ),
  );
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(existsSync(h.config)).toBe(false);
  expect(h.lines).toEqual([
    "err: lodge runner register: the machine code is wrong, spent, or expired; ask for a new code on the lodge page",
  ]);
});
test.each([
  [{ result: { machine: { id: "k-abc234" }, token: "lodgem_abc" } }],
  [{ result: { machine: { id: "m-abc234" }, token: "lodge_x" } }],
  [{ result: null }],
  [[]],
  [{ error: "refused" }],
])("register_refuses_a_malformed_answer %p", async (body) => {
  const h = harness(() => answer(body));
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(existsSync(h.config)).toBe(false);
  expect(h.lines).toEqual([
    "err: lodge runner register: https://lodge.example.org answered something other than a machine registration",
  ]);
});
test("register_refuses_a_non_json_answer", async () => {
  const h = harness(
    () => new Response("<html>", { status: 200, headers: { "Lodge-Version": "9.9.9" } }),
  );
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(h.lines).toEqual([
    "err: lodge runner register: https://lodge.example.org answered something other than JSON",
  ]);
});
test("register_reads_an_existing_config_before_spending_the_code", async () => {
  const h = harness();
  await runnerCommand(["register", "https://lodge.example.org"], h.io);
  chmodSync(h.config, 0o644);
  h.lines.length = 0;
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(h.requests.length).toBe(1);
  expect(h.lines).toEqual([
    `err: lodge runner register: ${h.config} can be read or written by other users; run chmod 600 ${h.config}`,
  ]);
});
test("register_needs_a_url", async () => {
  const h = harness();
  expect(await runnerCommand(["register"], h.io)).toBe(2);
  expect(h.lines).toEqual(["err: usage: lodge runner register <server-url>"]);
});
test.each([[[CODE]], [[CODE, "x"]]])(
  "register_refuses_a_code_given_as_an_argument %#",
  async (rest) => {
    const h = harness();
    expect(await runnerCommand(["register", "https://lodge.example.org", ...rest], h.io)).toBe(2);
    expect([h.requests.length, h.reads.count]).toEqual([0, 0]);
    expect(existsSync(h.config)).toBe(false);
    expect(h.lines).toEqual([
      "err: lodge runner register: give the machine code on standard input, not as an argument, since other users of this machine can read arguments",
    ]);
  },
);
test("register_reads_one_line_of_standard_input_as_the_code", async () => {
  const h = harness(undefined, undefined, `  ${CODE}  \nsecond line\n`);
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(0);
  expect(h.reads.count).toBe(1);
  expect(await h.requests[0]?.json()).toEqual({ code: CODE });
});
test.each([[""], ["  \n"], ["\nABCDE\n"]])(
  "register_refuses_no_code_on_standard_input %#",
  async (input) => {
    const h = harness(undefined, undefined, input);
    expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
    expect(h.requests.length).toBe(0);
    expect(h.lines).toEqual([
      "err: lodge runner register: no machine code on standard input; paste the code from the lodge page",
    ]);
  },
);
test("register_refuses_a_config_folder_it_cannot_write_before_reading_the_code", async () => {
  const h = harness();
  const xdg = dirname(dirname(h.config));
  mkdirSync(xdg, { mode: 0o500 });
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  chmodSync(xdg, 0o700);
  expect([h.requests.length, h.reads.count]).toEqual([0, 0]);
  expect(h.lines).toEqual([
    `err: lodge runner register: ${dirname(h.config)} cannot hold the runner config (EACCES); make it writable, or set XDG_CONFIG_HOME to another folder`,
  ]);
});
test("register_names_the_machine_to_revoke_when_the_write_fails_after_the_exchange", async () => {
  const h = harness(() => {
    rmSync(dirname(h.config), { recursive: true });
    writeFileSync(dirname(h.config), "");
    return registered();
  });
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(2);
  expect(h.requests.length).toBe(1);
  expect(h.lines).toEqual([
    `err: lodge runner register: registered m-abc234 but could not write ${h.config}; revoke m-abc234 on the lodge page and register again`,
  ]);
});
test("register_names_the_machine_it_replaces", async () => {
  const h = harness();
  await runnerCommand(["register", "https://lodge.example.org"], h.io);
  h.lines.length = 0;
  expect(await runnerCommand(["register", "http://localhost:8787"], h.io)).toBe(0);
  expect(h.lines[0]).toBe(
    "out: this replaces machine m-abc234 on https://lodge.example.org; revoke it on that server's lodge page",
  );
  expect(h.lines[1]).toBe("out: registered this machine as m-abc234 with http://localhost:8787");
});
test("register_leaves_the_agents_empty_when_claude_is_not_found", async () => {
  const h = harness(undefined, undefined, undefined, null);
  expect(await runnerCommand(["register", "https://lodge.example.org"], h.io)).toBe(0);
  expect(readConfig(h.config).agents).toEqual({});
});
