import { CLOSE, type Link } from "#core";

export interface LinkClose {
  readonly code: number;
  readonly reason: string;
}
// A close reason is at most 123 bytes.
const REASON_BYTES = 123;
export const REASONS = {
  failed: { code: CLOSE.failed, reason: "the server failed; reconnect" },
  helloFirst: { code: CLOSE.protocol, reason: "say hello first; update the runner" },
  challengeFirst: {
    code: CLOSE.protocol,
    reason: "wait for the challenge, then say hello; update the runner",
  },
  secondHello: { code: CLOSE.protocol, reason: "hello was already said; reconnect instead" },
  unknown: {
    code: CLOSE.unknown,
    reason: "the machine or its key is not known; register the machine again",
  },
  replaced: {
    code: CLOSE.replaced,
    reason: "another runner connected as this machine; stop one of them",
  },
  noHello: { code: CLOSE.silent, reason: "no hello within 10 seconds; reconnect" },
  silent: { code: CLOSE.silent, reason: "no frame for 90 seconds; reconnect" },
  flood: { code: CLOSE.flood, reason: "the runner sent faster than the server reads; reconnect" },
  notReading: { code: CLOSE.notReading, reason: "the runner did not read; reconnect" },
  binary: { code: CLOSE.protocol, reason: "send text frames; update the runner" },
  busy: { code: CLOSE.busy, reason: "the server is busy; try again later" },
  stopping: { code: CLOSE.stopping, reason: "the server is stopping; reconnect" },
} as const satisfies Readonly<Record<string, LinkClose>>;

// The parser's reason names a known field, except for an unknown field, whose name is the
// sender's text and is left out.
export function frameRefused(why: string): LinkClose {
  const named = why.endsWith(": unknown field") ? "unknown field" : why;
  return { code: CLOSE.protocol, reason: `frame refused (${named}); update the runner` };
}
export function versionsDiffer(server: string, runner: string): LinkClose {
  return {
    code: CLOSE.versions,
    reason: `the server runs lodge ${server}, the runner ${runner}; run one version on both`,
  };
}
// Every reason is ASCII: fixed text, a known field, or a checked version.
export function closeLink(link: Link, close: LinkClose): void {
  link.close(close.code, close.reason.slice(0, REASON_BYTES));
}
