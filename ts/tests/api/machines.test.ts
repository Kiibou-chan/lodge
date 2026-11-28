import { expect, test } from "bun:test";
import { hashSecret } from "#api";
import type { Machine } from "#app";
import { cases } from "./operation-cases.ts";
import { SESSION_COOKIE, world } from "./world.ts";

const refused = {
  error: { kind: "unauthorised", message: "the machine code is wrong, spent, or expired" },
};
async function result<T>(response: Response | Promise<Response>): Promise<T> {
  return ((await (await response).json()) as { result: T }).result;
}
async function registered() {
  const w = await world();
  const issued = await result<{ code: string; expires: string }>(
    w.asPerson("machine-code", { label: "laptop" }),
  );
  const response = await w.fetch(w.request("machine-register", { code: issued.code }, null));
  expect(response.status).toBe(200);
  const { machine, token } = await result<{ machine: Machine; token: string }>(response);
  return { w, issued, machine, token };
}

test("person_gets_a_code_and_the_machine_is_listed_after_register", async () => {
  const { w, issued, machine, token } = await registered();
  expect(issued.code).toMatch(/^[0-9A-Z]{5}(?:-[0-9A-Z]{5}){3}$/u);
  expect(issued.expires).toBe("2026-10-29T09:45:00+01:00");
  expect(token).toMatch(/^lodgem_/u);
  expect(machine).toMatchObject({ person: "ada", label: "laptop", revoked: null });
  const listed = await w.asPerson("machines");
  expect(await result(listed)).toEqual([machine]);
  const again = await w.fetch(w.request("machine-register", { code: issued.code }, null));
  expect(again.status).toBe(401);
  expect(await again.json()).toEqual(refused);
  await w.database.close();
});
test("the_machine_list_shows_when_a_link_replaced_a_live_one", async () => {
  const { w, machine } = await registered();
  expect(await w.accounts.noteLinkReplaced(machine.id)).toBe(true);
  expect(await result(w.asPerson("machines"))).toEqual([
    { ...machine, linkReplaced: "2026-10-29T09:30:00+01:00" },
  ]);
  await w.database.close();
});
test("no_column_holds_the_token_or_the_runner_key", async () => {
  const { w, machine, token } = await registered();
  const keys = await w.accounts.machineKeys(machine.id);
  expect(keys?.keys).toEqual({
    server: hashSecret(`lodge server key:${token}`),
    check: hashSecret(hashSecret(`lodge runner key:${token}`)),
  });
  const rows = [];
  for (const table of ["machines", "machine_codes", "events"] as const)
    for (const row of await w.database.db.selectFrom(table).selectAll().execute())
      rows.push(
        JSON.stringify(
          Object.values(row).map((v) =>
            v instanceof Uint8Array ? new TextDecoder().decode(v) : v,
          ),
        ),
      );
  expect(rows.join("\n")).toContain(keys?.keys.check ?? "missing");
  for (const secret of [token, hashSecret(`lodge runner key:${token}`)])
    expect(rows.join("\n")).not.toContain(secret);
  await w.database.close();
});
test("machine_token_is_refused_on_every_operation", async () => {
  const { w, token } = await registered();
  const operations = [
    ...cases.map(([operation, body]) => [operation, { project: "work", ...body }] as const),
    ["tokens", {}] as const,
    ["machines", {}] as const,
    ["machine-code", { label: "x" }] as const,
  ];
  for (const [operation, body] of operations) {
    const response = await w.fetch(w.request(operation, body, token));
    expect([operation, response.status, await response.json()]).toEqual([
      operation,
      401,
      {
        error: {
          kind: "unauthorised",
          message: "a machine token serves only the runner's link, not operations",
        },
      },
    ]);
  }
  await w.database.close();
});
test("expired_code_is_refused", async () => {
  const w = await world();
  const issued = await result<{ code: string }>(w.asPerson("machine-code", { label: "laptop" }));
  await w.clock.sleep(900);
  const response = await w.fetch(w.request("machine-register", { code: issued.code }, null));
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual(refused);
  expect(await w.accounts.machines()).toEqual([]);
  await w.database.close();
});
test("revoked_machine_has_no_keys", async () => {
  const { w, machine } = await registered();
  const revoked = await w.asPerson("machine-revoke", { machine: machine.id });
  expect(revoked.status).toBe(200);
  expect(await w.accounts.machineKeys(machine.id)).toBeNull();
  const listed = await result(w.asPerson("machines"));
  expect(listed).toEqual([{ ...machine, revoked: "2026-10-29T09:30:00+01:00" }]);
  const again = await w.asPerson("machine-revoke", { machine: machine.id });
  expect(again.status).toBe(404);
  await w.database.close();
});
test.each([
  ["machine-code", { label: "laptop" }],
  ["machines", {}],
  ["machine-revoke", { machine: "" }],
] as const)("person_only_%s_refuses_an_agent_token_and_another_origin", async (op, given) => {
  const { w, machine } = await registered();
  const body = op === "machine-revoke" ? { machine: machine.id } : given;
  const agent = await w.fetch(w.request(op, body));
  expect(agent.status).toBe(403);
  expect(await agent.json()).toEqual({
    error: { kind: "forbidden", message: `only the signed-in person may ${op}` },
  });
  await w.asPerson("projects");
  const request = w.request(op, body, null);
  request.headers.set("Cookie", SESSION_COOKIE);
  request.headers.set("Origin", "https://other.test");
  expect((await w.fetch(request)).status).toBe(403);
  expect(await w.accounts.machines()).toEqual([machine]);
  expect(await w.database.db.selectFrom("machine_codes").selectAll().execute()).toEqual([]);
  await w.database.close();
});
test.each([
  ["machine-code", { label: "" }],
  ["machine-code", { label: "a\nb" }],
  ["machine-code", {}],
  ["machine-register", {}],
  ["machine-register", { code: 7 }],
] as const)("malformed_%s_is_a_usage_error", async (op, body) => {
  const w = await world();
  const response =
    op === "machine-register"
      ? await w.fetch(w.request(op, body, null))
      : await w.asPerson(op, body);
  expect(response.status).toBe(400);
  await w.database.close();
});
test.each(["[]", '"code"', "null", "7"])("machine_register_refuses_a_body_%s", async (body) => {
  const w = await world();
  const response = await w.fetch(
    new Request("https://lodge.test/api/v1/machine-register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  );
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: { kind: "usage", message: "the body is not a JSON object" },
  });
  await w.database.close();
});
test("registration_logs_no_code_token_or_key", async () => {
  const w = await world();
  const first = await result<{ code: string }>(w.asPerson("machine-code", { label: "laptop" }));
  const register = (code: string) => w.fetch(w.request("machine-register", { code }, null));
  const answer = await result<{ token: string }>(register(first.code));
  await register(first.code);
  await register("WRONG-WRONG-WRONG-WRONG");
  const second = await result<{ code: string }>(w.asPerson("machine-code", { label: "desk" }));
  await w.clock.sleep(900);
  await register(second.code);
  const secrets = [
    first.code,
    first.code.replaceAll("-", ""),
    second.code,
    answer.token,
    hashSecret(`lodge runner key:${answer.token}`),
  ];
  for (const secret of secrets) expect(w.logs.join("\n")).not.toContain(secret);
  await w.database.close();
});
