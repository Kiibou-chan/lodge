import { CLOSE, type Link, type LinkEvents, oneLine, serverUrl } from "#core";
import { RunnerError } from "./config.ts";

const PATH = "/api/v1/runner";
const OPEN = 1;

// The runner endpoint of a server URL: https becomes wss, http (loopback only) becomes ws.
export function runnerUrl(server: string): string {
  const origin = serverUrl(server);
  if (origin === null)
    throw new RunnerError(
      `${oneLine(server)} is not a server URL; use https://, or http:// to this machine only`,
    );
  return `${origin.replace(/^http/u, "ws")}${PATH}`;
}
function checked(url: string): string {
  const server = url.endsWith(PATH) ? url.slice(0, -PATH.length).replace(/^ws/u, "http") : "";
  if (!/^wss?:/u.test(url) || serverUrl(server) === null || runnerUrl(server) !== url)
    throw new RunnerError(
      `${oneLine(url)} is not a runner URL; use wss://, or ws:// to this machine`,
    );
  return url;
}
// The one module that opens a client socket. The token never travels: the machine and the nonce
// are the only headers, and the proofs go in frames.
export function websocketLink(
  url: string,
  machine: string,
  nonce: string,
  events: LinkEvents,
): Link {
  const socket = new WebSocket(checked(url), {
    headers: { "Lodge-Machine": machine, "Lodge-Nonce": nonce },
    // The hub offers none either; an inflated frame's size would be bounded by nothing lodge sets.
    perMessageDeflate: false,
  });
  let ours: { readonly code: number; readonly reason: string } | null = null;
  let ended = false;
  const link: Link = {
    send(text) {
      if (ended || ours !== null || socket.readyState !== OPEN) return false;
      socket.send(text);
      return true;
    },
    close(code, reason) {
      if (ended || ours !== null) return;
      ours = { code, reason };
      socket.close(code, reason);
    },
  };
  socket.addEventListener("message", (event) => {
    if (ended || ours !== null) return;
    if (typeof event.data === "string") events.message(event.data);
    else link.close(CLOSE.protocol, "binary frame");
  });
  socket.addEventListener("close", (event) => {
    if (ended) return;
    ended = true;
    const { code, reason } = ours ?? event;
    events.closed(code, reason);
  });
  return link;
}
