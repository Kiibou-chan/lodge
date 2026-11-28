const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
const LOOPBACK_HTTP = new RegExp(
  `^http://(?:${LOOPBACK.map((h) => h.replace(/[.[\]]/gu, "\\$&")).join("|")})(?::[0-9]+)?/?$`,
  "u",
);
// Whether a URL's host name, as URL.hostname gives it, names this machine.
export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK.includes(hostname);
}
// A lodge server's URL: https, or http on this machine, with no user, path, query, or fragment.
// Answers its origin, so one server written two ways answers one text, or null.
export function serverUrl(url: string): string | null {
  if (!/^https?:\/\/[^/@?#\p{White_Space}\uFEFF]+\/?$/u.test(url)) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return null;
  }
  if (
    !(
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname))
    ) ||
    (parsed.protocol === "http:" && !LOOPBACK_HTTP.test(url)) ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    url.includes("?") ||
    url.includes("#")
  )
    return null;
  return parsed.origin;
}
