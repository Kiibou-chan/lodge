import { describe, expect, mock, test } from "bun:test";
import { postOperation } from "../../server/folders/postOperation.ts";

const origin = "http://localhost:4600";
const served = "https://shelf-host.example.invalid:8445";

async function post(headers: HeadersInit, body = '{"project":"garden"}') {
  const request = new Request(`${origin}/api/v1/folder-set`, { method: "POST", headers, body });
  const dispatch = mock(async (_operation: string, _body: Record<string, unknown>) =>
    Response.json({ result: null }),
  );
  return {
    response: await postOperation(request, [origin, served], "folder-set", dispatch),
    dispatch,
  };
}

describe("POST dispatch", () => {
  test("refuses a cross-origin JSON request before dispatch", async () => {
    const { response, dispatch } = await post({
      Origin: "https://shelf.example.invalid",
      "Content-Type": "application/json",
    });
    expect(response.status).toBe(403);
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("refuses a same-origin text request containing JSON before dispatch", async () => {
    const { response, dispatch } = await post({
      Origin: origin,
      "Content-Type": "text/plain",
    });
    expect(response.status).toBe(415);
    expect(dispatch).not.toHaveBeenCalled();
  });
  test("accepts same-origin JSON with a charset", async () => {
    const { response, dispatch } = await post({
      Origin: origin,
      "Content-Type": "Application/JSON; charset=utf-8",
    });
    expect(response.status).toBe(200);
    expect(dispatch).toHaveBeenCalledWith("folder-set", { project: "garden" });
  });

  test("accepts JSON from another address the prototype is served at", async () => {
    const { response, dispatch } = await post({
      Origin: served,
      "Content-Type": "application/json",
    });
    expect(response.status).toBe(200);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test("accepts JSON from a caller without an Origin header", async () => {
    const { response, dispatch } = await post({ "Content-Type": "application/json" });
    expect(response.status).toBe(200);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  test("refuses an opaque Origin", async () => {
    const { response, dispatch } = await post({
      Origin: "null",
      "Content-Type": "application/json",
    });
    expect(response.status).toBe(403);
    expect(dispatch).not.toHaveBeenCalled();
  });

  for (const body of ["{", "null", "[]"]) {
    test(`refuses an invalid operation body (${body})`, async () => {
      const { response, dispatch } = await post({ "Content-Type": "application/json" }, body);
      expect(response.status).toBe(400);
      expect(dispatch).not.toHaveBeenCalled();
    });
  }
});
