import { FRAME_LIMIT, type Link, type Timers } from "#core";
import { REASONS } from "./runner-close.ts";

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
  // Closes every link as the server stopping and cancels what each scheduled.
  stopping(): void;
  // The timers the stop waits on for the requests in flight.
  readonly timers: Timers;
}
// After a signal, the requests in flight are checked for this often, and forced after DRAIN_MS.
const DRAIN_CHECK_MS = 100;
const DRAIN_MS = 5_000;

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
          // A compressed frame's inflated size is bounded by nothing lodge sets.
          perMessageDeflate: false,
          open: (ws) => {
            sockets.opened(ws.data, {
              // 0: dropped; -1: queued under back-pressure, which closeOnBackpressureLimit bounds.
              send: (text) => ws.send(text) !== 0,
              close: (code, reason) => ws.close(code, reason),
            });
          },
          message: (ws, message) => {
            if (typeof message === "string") sockets.message(ws.data, message);
            else ws.close(REASONS.binary.code, REASONS.binary.reason);
          },
          close: (ws, code, reason) => sockets.close(ws.data, code, reason),
        },
      })
    : Bun.serve({ fetch: fetch as (request: Request) => Promise<Response>, ...common });
  return new Promise((resolve, reject) => {
    let stopping = false;
    // Set while requests in flight are waited for after the links were closed.
    let force: (() => void) | null = null;
    const stop = () => {
      if (force) return force();
      if (stopping) {
        void server.stop(true);
        return;
      }
      stopping = true;
      if (sockets) {
        sockets.stopping();
        // Bun 1.3's promise for a stop never settles once the server has closed a WebSocket
        // itself, so neither is awaited; a forced stop has closed every connection when it returns.
        server.stop().catch(() => {});
        let waited = 0;
        const cancel = sockets.timers.every(DRAIN_CHECK_MS, () => {
          waited += DRAIN_CHECK_MS;
          if (server.pendingRequests === 0 || waited >= DRAIN_MS) force?.();
        });
        force = () => {
          force = null;
          cancel();
          server.stop(true).catch(() => {});
          cleanup();
          resolve();
        };
        if (server.pendingRequests === 0) force();
        return;
      }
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
