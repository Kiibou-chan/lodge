import { expect, mock, spyOn, test } from "bun:test";
import { listen } from "#api";
import { FRAME_LIMIT, type Link } from "#core";
import { FakeTimers } from "../runner/fake-timers.ts";

test.each(["SIGINT", "SIGTERM"] as const)(
  "%s starts graceful shutdown and a repeated signal forces it",
  async (first) => {
    const second = first === "SIGINT" ? "SIGTERM" : "SIGINT";
    const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")] as const;
    const stopped = Promise.withResolvers<void>();
    const stop = mock((_force?: boolean) => stopped.promise);
    const serve = spyOn(Bun, "serve").mockReturnValue({
      stop,
      pendingRequests: 0,
    } as unknown as ReturnType<typeof Bun.serve>);
    const fetch = async () => new Response("ok");
    const listening = listen(fetch, "127.0.0.1", 8787);
    let settled = false;
    const done = listening.finally(() => {
      settled = true;
    });
    try {
      expect(serve).toHaveBeenCalledWith({
        fetch,
        hostname: "127.0.0.1",
        port: 8787,
        maxRequestBodySize: Infinity,
      });
      expect(process.listenerCount("SIGINT")).toBe(before[0] + 1);
      expect(process.listenerCount("SIGTERM")).toBe(before[1] + 1);
      process.emit(first);
      expect(stop).toHaveBeenCalledTimes(1);
      expect(stop).toHaveBeenNthCalledWith(1);
      await Promise.resolve();
      expect(settled).toBe(false);
      process.emit(second);
      expect(stop).toHaveBeenCalledTimes(2);
      expect(stop).toHaveBeenNthCalledWith(2, true);
      await Promise.resolve();
      expect(settled).toBe(false);
      stopped.resolve();
      await done;
      expect(process.listenerCount("SIGINT")).toBe(before[0]);
      expect(process.listenerCount("SIGTERM")).toBe(before[1]);
    } finally {
      if (process.listenerCount(first) > before[first === "SIGINT" ? 0 : 1]) process.emit(first);
      stopped.resolve();
      await done;
      serve.mockRestore();
    }
  },
);

test("a rejected graceful stop removes both signal handlers and preserves the error", async () => {
  const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")] as const;
  const stopped = Promise.withResolvers<void>();
  const stop = mock(() => stopped.promise);
  const serve = spyOn(Bun, "serve").mockReturnValue({
    stop,
    pendingRequests: 0,
  } as unknown as ReturnType<typeof Bun.serve>);
  const error = new Error("shutdown failed");
  const listening = listen(async () => new Response("ok"), "127.0.0.1", 8787);
  const outcome = listening.catch((reason: unknown) => reason);
  try {
    process.emit("SIGTERM");
    expect(stop).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledWith();
    stopped.reject(error);
    expect(await outcome).toBe(error);
    expect(process.listenerCount("SIGINT")).toBe(before[0]);
    expect(process.listenerCount("SIGTERM")).toBe(before[1]);
  } finally {
    stopped.resolve();
    await outcome;
    serve.mockRestore();
  }
});

function captured(serve: ReturnType<typeof spyOn<typeof Bun, "serve">>) {
  return serve.mock.calls[0]?.[0] as unknown as {
    fetch: (request: Request, server: unknown) => Promise<Response | undefined>;
    websocket: {
      maxPayloadLength: number;
      backpressureLimit: number;
      closeOnBackpressureLimit: boolean;
      perMessageDeflate: boolean;
      open(ws: unknown): void;
      message(ws: unknown, message: string | Buffer): void;
      close(ws: unknown, code: number, reason: string): void;
    };
  };
}

test("without_socket_handlers_bun_serve_gets_no_websocket_option", async () => {
  const stop = mock(() => Promise.resolve());
  const serve = spyOn(Bun, "serve").mockReturnValue({
    stop,
    pendingRequests: 0,
  } as unknown as ReturnType<typeof Bun.serve>);
  const listening = listen(async () => new Response("ok"), "127.0.0.1", 8787, undefined);
  try {
    expect(Object.keys(captured(serve))).not.toContain("websocket");
  } finally {
    process.emit("SIGTERM");
    await listening;
    serve.mockRestore();
  }
});

test("socket_handlers_reach_bun_serve_and_a_bun_socket_becomes_a_link", async () => {
  const stop = mock(() => Promise.resolve());
  const serve = spyOn(Bun, "serve").mockReturnValue({
    stop,
    pendingRequests: 0,
  } as unknown as ReturnType<typeof Bun.serve>);
  const heard: unknown[] = [];
  let link: Link | null = null;
  const data = { machine: "m-3m8qk2", nonce: "n" };
  const upgrades: unknown[] = [];
  const listening = listen(
    async (request, upgrade) => {
      if (upgrade?.(request, data)) return undefined;
      return new Response("no");
    },
    "127.0.0.1",
    8787,
    {
      opened: (d, l) => {
        heard.push(["open", d]);
        link = l;
      },
      message: (d, text) => heard.push(["message", d, text]),
      close: (d, code, reason) => heard.push(["close", d, code, reason]),
      stopping: () => {},
      timers: new FakeTimers(),
    },
  );
  try {
    const options = captured(serve);
    expect(options.websocket.maxPayloadLength).toBe(FRAME_LIMIT);
    expect(options.websocket.closeOnBackpressureLimit).toBe(true);
    expect(options.websocket.backpressureLimit).toBe(4 * FRAME_LIMIT);
    expect(options.websocket.perMessageDeflate).toBe(false);
    const request = new Request("http://lodge.test/api/v1/runner");
    const server = {
      upgrade: (r: Request, o: { data: unknown }) => {
        upgrades.push([r, o]);
        return true;
      },
    };
    expect(await options.fetch(request, server)).toBeUndefined();
    expect(upgrades).toEqual([[request, { data }]]);
    const statuses = [7, -1, 0];
    const closes: unknown[] = [];
    const ws = {
      data,
      send: mock((_text: string) => statuses.shift()),
      close: mock((code: number, reason: string) => closes.push([code, reason])),
    };
    options.websocket.open(ws);
    expect(heard).toEqual([["open", data]]);
    const l = link as Link | null;
    expect([l?.send("a"), l?.send("b"), l?.send("c")]).toEqual([true, true, false]);
    expect(ws.send.mock.calls).toEqual([["a"], ["b"], ["c"]]);
    l?.close(4002, "why");
    expect(closes).toEqual([[4002, "why"]]);
    options.websocket.message(ws, "frame");
    options.websocket.message(ws, Buffer.from("binary"));
    expect(closes.at(-1)).toEqual([4002, "send text frames; update the runner"]);
    options.websocket.close(ws, 1000, "bye");
    expect(heard.slice(1)).toEqual([
      ["message", data, "frame"],
      ["close", data, 1000, "bye"],
    ]);
  } finally {
    process.emit("SIGTERM");
    await listening;
    serve.mockRestore();
  }
});

test("with_socket_handlers_the_first_signal_ends_every_runner_link_then_stops_at_once", async () => {
  const order: unknown[] = [];
  const stop = mock((force?: boolean) => {
    order.push(["stop", force]);
    return Promise.resolve();
  });
  const serve = spyOn(Bun, "serve").mockReturnValue({
    stop,
    pendingRequests: 0,
  } as unknown as ReturnType<typeof Bun.serve>);
  const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")] as const;
  const listening = listen(async () => new Response("no"), "127.0.0.1", 8787, {
    opened: () => {},
    message: () => {},
    close: () => {},
    stopping: () => order.push(["stopping"]),
    timers: new FakeTimers(),
  });
  try {
    process.emit("SIGTERM");
    await listening;
    expect(order).toEqual([["stopping"], ["stop", undefined], ["stop", true]]);
    expect(process.listenerCount("SIGINT")).toBe(before[0]);
    expect(process.listenerCount("SIGTERM")).toBe(before[1]);
  } finally {
    if (process.listenerCount("SIGTERM") > before[1]) process.emit("SIGTERM");
    await listening;
    serve.mockRestore();
  }
});

// Bun 1.3's forced stop never settles once the server has closed a WebSocket itself.
test("with_socket_handlers_serving_ends_when_the_forced_stop_returns_though_its_promise_never_settles", async () => {
  const stop = mock((_force?: boolean) => new Promise<void>(() => {}));
  const serve = spyOn(Bun, "serve").mockReturnValue({
    stop,
    pendingRequests: 0,
  } as unknown as ReturnType<typeof Bun.serve>);
  const before = [process.listenerCount("SIGINT"), process.listenerCount("SIGTERM")] as const;
  const listening = listen(async () => new Response("no"), "127.0.0.1", 8787, {
    opened: () => {},
    message: () => {},
    close: () => {},
    stopping: () => {},
    timers: new FakeTimers(),
  });
  let settled = false;
  const done = listening.finally(() => {
    settled = true;
  });
  try {
    process.emit("SIGTERM");
    for (let i = 0; i < 5 && !settled; i++) await Promise.resolve();
    expect(settled).toBe(true);
    expect(stop.mock.calls).toEqual([[], [true]]);
    expect(process.listenerCount("SIGINT")).toBe(before[0]);
    expect(process.listenerCount("SIGTERM")).toBe(before[1]);
  } finally {
    if (process.listenerCount("SIGTERM") > before[1]) process.emit("SIGTERM");
    serve.mockRestore();
  }
  await done;
});

// Requests in flight run on after the signal, until none is left or 5 seconds have passed.
test.each([
  ["the_last_request_ends", 0, 100],
  ["5_seconds_pass", 1, 5_000],
] as const)("with_socket_handlers_a_stop_forces_once_%s", async (_name, left, after) => {
  const server = {
    pendingRequests: 1,
    stop: mock((_force?: boolean) => new Promise<void>(() => {})),
  };
  const serve = spyOn(Bun, "serve").mockReturnValue(
    server as unknown as ReturnType<typeof Bun.serve>,
  );
  const timers = new FakeTimers();
  const before = process.listenerCount("SIGTERM");
  const listening = listen(async () => new Response("no"), "127.0.0.1", 8787, {
    opened: () => {},
    message: () => {},
    close: () => {},
    stopping: () => {},
    timers,
  });
  let settled = false;
  const done = listening.finally(() => {
    settled = true;
  });
  try {
    process.emit("SIGTERM");
    timers.advance(after - 1);
    server.pendingRequests = left;
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(server.stop.mock.calls).toEqual([[]]);
    timers.advance(1);
    for (let i = 0; i < 5 && !settled; i++) await Promise.resolve();
    expect(settled).toBe(true);
    expect(server.stop.mock.calls).toEqual([[], [true]]);
    expect(timers.count).toBe(0);
  } finally {
    if (process.listenerCount("SIGTERM") > before) process.emit("SIGTERM");
    serve.mockRestore();
  }
  await done;
});
