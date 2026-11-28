import { expect, test } from "bun:test";
import { handler } from "#api";
import { world } from "./world.ts";

test.each([
  ["post_only", "/api/v1/search", "GET", null, null, 400, "use POST"],
  ["json_only", "/api/v1/search", "POST", "text/plain", "{}", 400, "send JSON"],
  [
    "body_must_be_json",
    "/api/v1/search",
    "POST",
    "application/json",
    "{",
    400,
    "the body is not JSON",
  ],
  [
    "body_must_be_an_object",
    "/api/v1/search",
    "POST",
    "application/json",
    "[]",
    400,
    "the body is not a JSON object",
  ],
  [
    "unknown_operation_is_not_found",
    "/api/v1/missing",
    "POST",
    "application/json",
    "{}",
    404,
    "no operation named missing",
  ],
  ["other_paths_are_not_found", "/missing", "GET", null, null, 404, "nothing here"],
] as const)("%s", async (_name, path, method, contentType, body, status, message) => {
  const w = await world();
  const response = await w.fetch(
    new Request(`https://lodge.test${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${w.issued.secret}`,
        ...(contentType ? { "Content-Type": contentType } : {}),
      },
      body,
    }),
  );
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ error: { message } });
  await w.database.close();
});
test.each(["application/json; charset=utf-8", "Application/JSON"])(
  "json_content_type_is_accepted %s",
  async (contentType) => {
    const w = await world();
    const request = w.request("search", { project: "work" });
    request.headers.set("Content-Type", contentType);
    const response = await w.fetch(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty("result");
    await w.database.close();
  },
);
test("every_answer_carries_the_version_and_no_store", async () => {
  const w = await world();
  for (const req of [
    w.request("search", { project: "work" }),
    w.request("search", []),
    w.request("missing"),
  ]) {
    const r = await w.fetch(req);
    expect(r.headers.get("Lodge-Version")).toBe("0.3.0");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Content-Type")).toContain("application/json");
  }
  await w.database.close();
});
test("unexpected_error_is_internal_without_detail", async () => {
  const w = await world();
  const r = await handler({
    ...w.options,
    lodgeFor: () => {
      throw new TypeError("synthetic failure");
    },
  })(w.request("search", { project: "work" }));
  expect(r.status).toBe(500);
  expect(await r.json()).toEqual({
    error: { kind: "internal", message: "the server failed; see its log" },
  });
  expect(w.logs.join("")).toContain("synthetic failure");
  expect(w.logs.join("")).not.toContain(w.issued.secret);
  await w.database.close();
});

const RUNNER_HEADERS = { "Lodge-Machine": "m-3m8qk2", "Lodge-Nonce": "A".repeat(43) };
test("the_runner_path_upgrades_a_get_before_get_is_refused", async () => {
  const w = await world();
  const fetch = handler(w.options);
  const upgrades: unknown[] = [];
  const request = new Request("https://lodge.test/api/v1/runner", {
    headers: { ...RUNNER_HEADERS, Cookie: "lodge_session=x" },
  });
  const answer = await fetch(request, (r, data) => {
    upgrades.push([r, data]);
    return true;
  });
  expect(answer).toBeUndefined();
  expect(upgrades).toEqual([[request, { machine: "m-3m8qk2", nonce: "A".repeat(43) }]]);
  await w.database.close();
});
test("the_runner_path_answers_401_without_a_body_for_a_missing_or_malformed_header", async () => {
  const w = await world();
  const upgrade = () => {
    throw new Error("not upgraded");
  };
  for (const headers of [{}, { ...RUNNER_HEADERS, "Lodge-Nonce": "short" }]) {
    const r = await handler(w.options)(
      new Request("https://lodge.test/api/v1/runner", { headers }),
      upgrade,
    );
    expect(r?.status).toBe(401);
    expect(await r?.text()).toBe("");
    expect(r?.headers.get("Cache-Control")).toBe("no-store");
  }
  await w.database.close();
});
test("the_runner_path_refuses_a_request_that_is_not_a_websocket", async () => {
  const w = await world();
  const r = await handler(w.options)(
    new Request("https://lodge.test/api/v1/runner", { headers: RUNNER_HEADERS }),
    () => false,
  );
  expect(r?.status).toBe(400);
  expect(await r?.json()).toMatchObject({ error: { message: "open a WebSocket to this path" } });
  await w.database.close();
});
test("every_other_get_is_still_refused_and_the_runner_path_needs_sockets", async () => {
  const w = await world();
  const upgrade = () => true;
  for (const [path, headers] of [
    ["/api/v1/search", RUNNER_HEADERS],
    ["/api/v1/runner/x", RUNNER_HEADERS],
    ["/api/v1/runners", RUNNER_HEADERS],
  ] as const) {
    const r = await handler(w.options)(
      new Request(`https://lodge.test${path}`, { headers }),
      upgrade,
    );
    expect(r?.status).toBe(400);
    expect(await r?.json()).toMatchObject({ error: { message: "use POST" } });
  }
  const without = await handler(w.options)(
    new Request("https://lodge.test/api/v1/runner", { headers: RUNNER_HEADERS }),
  );
  expect(without.status).toBe(400);
  expect(await without.json()).toMatchObject({ error: { message: "use POST" } });
  const post = await handler(w.options)(
    new Request("https://lodge.test/api/v1/runner", {
      method: "POST",
      headers: { ...RUNNER_HEADERS, "Content-Type": "application/json" },
      body: "{}",
    }),
    upgrade,
  );
  expect(post?.status).toBe(401);
  await w.database.close();
});
