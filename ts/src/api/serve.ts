import { FRAME_LIMIT, type Link } from "#core";

export function withoutYamlLogging(env: Record<string, string | undefined>): void {
  delete env["LOG_TOKENS"];
  delete env["LOG_STREAM"];
}

export type Upgrade<D> = (request: Request, data: D) => boolean;
export type Fetch<D> = (request: Request, upgrade?: Upgrade<D>) => Promise<Response | undefined>;
export interface SocketHandlers<D> {
  opened(data: D, link: Link): void;
  message(data: D, text: string): void;
  close(data: D, code: number, reason: string): void;
}
const BINARY: readonly [number, string] = [4002, "send text frames; update the runner"];

// The only module that opens a server socket.
export function listen<D extends object>(
  fetch: Fetch<D>,
  host: string,
  port: number,
  sockets?: SocketHandlers<D>,
): Promise<void> {
  const common = {
    hostname: host,
    port,
    // The handler enforces the cap so oversized requests receive a JSON error.
    maxRequestBodySize: Infinity,
  };
  const server = sockets
    ? Bun.serve<D>({
        ...common,
        fetch: (request, bun) => fetch(request, (r, data) => bun.upgrade(r, { data } as never)),
        websocket: {
          maxPayloadLength: FRAME_LIMIT,
          backpressureLimit: 4 * FRAME_LIMIT,
          closeOnBackpressureLimit: true,
          open: (ws) =>
            sockets.opened(ws.data, {
              // 0: dropped; -1: queued under back-pressure, which closeOnBackpressureLimit bounds.
              send: (text) => ws.send(text) !== 0,
              close: (code, reason) => ws.close(code, reason),
            }),
          message: (ws, message) =>
            typeof message === "string" ? sockets.message(ws.data, message) : ws.close(...BINARY),
          close: (ws, code, reason) => sockets.close(ws.data, code, reason),
        },
      })
    : Bun.serve({ fetch: fetch as (request: Request) => Promise<Response>, ...common });
  return new Promise((resolve, reject) => {
    let stopping = false;
    const stop = () => {
      if (stopping) {
        void server.stop(true);
        return;
      }
      stopping = true;
      void server.stop().then(
        () => {
          cleanup();
          resolve();
        },
        (error: unknown) => {
          cleanup();
          reject(error);
        },
      );
    };
    const cleanup = () => {
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });
}
