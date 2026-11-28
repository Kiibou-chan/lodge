import { afterEach, beforeEach, expect, test } from "bun:test";
import { CLOSE } from "#core";
import { RunnerError, runnerUrl, websocketLink } from "#runner";

const URL_ = "wss://lodge.example.org/api/v1/runner";
const MACHINE = "m-abc234";
const NONCE = "N".repeat(43);

// Stands in for the global WebSocket: records what the link asks of it and lets a test act as
// the far end.
class Recording extends EventTarget {
  static made: Recording[] = [];
  readyState = 0;
  readonly sent: string[] = [];
  readonly closes: { code: number; reason: string }[] = [];
  constructor(
    readonly url: string,
    readonly options: unknown,
  ) {
    super();
    Recording.made.push(this);
  }
  send(text: string): void {
    this.sent.push(text);
  }
  close(code: number, reason: string): void {
    this.closes.push({ code, reason });
    this.readyState = 2;
  }
  open(): void {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  receive(data: unknown): void {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
  ended(code: number, reason: string): void {
    this.readyState = 3;
    this.dispatchEvent(new CloseEvent("close", { code, reason }));
  }
}
const real = globalThis.WebSocket;
beforeEach(() => {
  Recording.made = [];
  globalThis.WebSocket = Recording as unknown as typeof WebSocket;
});
afterEach(() => {
  globalThis.WebSocket = real;
});
function opened() {
  const heard: string[] = [];
  const link = websocketLink(URL_, MACHINE, NONCE, {
    message: (text) => heard.push(`message ${text}`),
    closed: (code, reason) => heard.push(`closed ${code} ${reason}`),
  });
  const socket = Recording.made[0];
  if (!socket) throw new Error("no socket was made");
  return { link, socket, heard };
}

test("the_runner_url_is_the_server_with_the_runner_path_and_https_turned_to_wss", () => {
  expect(runnerUrl("https://lodge.example.org")).toBe(URL_);
  expect(runnerUrl("https://lodge.example.org/")).toBe(URL_);
  expect(runnerUrl("http://127.0.0.1:8787")).toBe("ws://127.0.0.1:8787/api/v1/runner");
  expect(runnerUrl("http://[::1]:8787")).toBe("ws://[::1]:8787/api/v1/runner");
  expect(runnerUrl("http://localhost")).toBe("ws://localhost/api/v1/runner");
  for (const server of ["http://lodge.example.org", "ftp://lodge.example.org", "https://a@b.org"])
    expect(() => runnerUrl(server)).toThrow(RunnerError);
});
test("the_link_sends_the_machine_and_the_nonce_as_its_only_headers_and_offers_no_deflate", () => {
  const { socket } = opened();
  expect(socket.url).toBe(URL_);
  expect(socket.options).toEqual({
    headers: { "Lodge-Machine": MACHINE, "Lodge-Nonce": NONCE },
    perMessageDeflate: false,
  });
});
test("a_url_other_than_a_runner_url_is_refused_before_any_socket", () => {
  for (const url of [
    "ws://lodge.example.org/api/v1/runner",
    "https://lodge.example.org/api/v1/runner",
    "wss://lodge.example.org/api/v1/other",
    "wss://lodge.example.org/api/v1/runner?token=lodgem_x",
    "wss://user:secret@lodge.example.org/api/v1/runner",
    "ws://10.0.0.1/api/v1/runner",
  ])
    expect(() => websocketLink(url, MACHINE, NONCE, { message() {}, closed() {} })).toThrow(
      RunnerError,
    );
  expect(Recording.made).toEqual([]);
});
test("text_frames_reach_the_events_and_send_waits_for_the_open_socket", () => {
  const { link, socket, heard } = opened();
  expect(link.send("early")).toBe(false);
  socket.open();
  expect(link.send("hello")).toBe(true);
  socket.receive("challenge");
  expect(socket.sent).toEqual(["hello"]);
  expect(heard).toEqual(["message challenge"]);
});
test("a_binary_frame_closes_the_link_as_a_protocol_fault", () => {
  const { socket, heard } = opened();
  socket.open();
  socket.receive(new Uint8Array([1, 2, 3]));
  expect(socket.closes).toEqual([{ code: CLOSE.protocol, reason: "binary frame" }]);
  socket.ended(1006, "");
  expect(heard).toEqual([`closed ${CLOSE.protocol} binary frame`]);
});
test("the_far_ends_close_is_reported_once_with_its_code_and_later_sends_fail", () => {
  const { link, socket, heard } = opened();
  socket.open();
  socket.ended(CLOSE.replaced, "another runner connected as this machine; stop one of them");
  socket.ended(1006, "");
  expect(heard).toEqual([
    `closed ${CLOSE.replaced} another runner connected as this machine; stop one of them`,
  ]);
  expect(link.send("late")).toBe(false);
});
test("a_close_from_this_end_is_reported_with_this_ends_code", () => {
  const { link, socket, heard } = opened();
  socket.open();
  link.close(CLOSE.serverProof, "the server's proof is wrong");
  link.close(1000, "again");
  expect(socket.closes).toEqual([
    { code: CLOSE.serverProof, reason: "the server's proof is wrong" },
  ]);
  expect(link.send("after")).toBe(false);
  socket.ended(1005, "");
  expect(heard).toEqual([`closed ${CLOSE.serverProof} the server's proof is wrong`]);
});
// Only a socket shows what Bun itself puts on the upgrade: the two headers and no deflate offer.
test("over_loopback_the_upgrade_carries_the_two_headers_and_no_extension", async () => {
  globalThis.WebSocket = real;
  const seen: Headers[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request, bun) {
      seen.push(request.headers);
      return bun.upgrade(request) ? undefined : new Response(null, { status: 400 });
    },
    websocket: { message() {}, open: (ws) => ws.close(CLOSE.replaced, "done") },
  });
  try {
    const closed = Promise.withResolvers<number>();
    websocketLink(runnerUrl(`http://127.0.0.1:${server.port}`), MACHINE, NONCE, {
      message() {},
      closed: (code) => closed.resolve(code),
    });
    expect(await closed.promise).toBe(CLOSE.replaced);
    const [headers] = seen;
    expect(headers?.get("Lodge-Machine")).toBe(MACHINE);
    expect(headers?.get("Lodge-Nonce")).toBe(NONCE);
    expect(headers?.get("Sec-WebSocket-Extensions")).toBeNull();
    expect(headers?.get("Authorization")).toBeNull();
    expect(headers?.get("Cookie")).toBeNull();
  } finally {
    void server.stop(true);
  }
});
