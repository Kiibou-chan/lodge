import { FRAME_LIMIT, type Link } from "#core";
import { closeLink, REASONS } from "./runner-close.ts";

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
  // Every open runner link, by its Bun socket.
  const links = new Map<object, Link>();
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
            const link: Link = {
              // 0: dropped; -1: queued under back-pressure, which closeOnBackpressureLimit bounds.
              send: (text) => ws.send(text) !== 0,
              close: (code, reason) => ws.close(code, reason),
            };
            links.set(ws, link);
            sockets.opened(ws.data, link);
          },
          message: (ws, message) => {
            if (typeof message === "string") sockets.message(ws.data, message);
            else ws.close(REASONS.binary.code, REASONS.binary.reason);
          },
          close: (ws, code, reason) => {
            links.delete(ws);
            sockets.close(ws.data, code, reason);
          },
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
      // Bun's graceful stop waits for every open WebSocket, so runner links are closed first.
      if (sockets) for (const link of links.values()) closeLink(link, REASONS.stopping);
      void (sockets ? server.stop(true) : server.stop()).then(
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
