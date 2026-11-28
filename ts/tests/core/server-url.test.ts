import { expect, test } from "bun:test";
import { isLoopbackHost, serverUrl } from "#core";

test.each([
  "http://example.org",
  "https://host/path",
  "https://host?x=1",
  "https://host#x",
  "https://user@host",
  "ftp://host",
  "http://127.0.0.2",
  "bad",
  "https://host?",
  "https://host#",
  "https://host/a/..",
  "https://host/.",
  "https://@host",
  "https:host",
  " https://host",
  "http://127.1",
  "http://localhost.example.org",
  "",
  "https://ho st",
  "https://ho\u2003st",
  "https://ho\ufeffst",
])("server_url_refuses %p", (url) => {
  expect(serverUrl(url)).toBeNull();
});
test.each([
  ["http://localhost:8787", "http://localhost:8787"],
  ["http://127.0.0.1:9", "http://127.0.0.1:9"],
  ["http://[::1]:9", "http://[::1]:9"],
  ["https://lodge.example.org", "https://lodge.example.org"],
  ["https://lodge.example.org/", "https://lodge.example.org"],
  ["http://localhost/", "http://localhost"],
  ["https://Lodge.Example.ORG", "https://lodge.example.org"],
  ["https://lodge.example.org:443/", "https://lodge.example.org"],
  ["http://localhost:80", "http://localhost"],
  ["https://b\u00fccher.example", "https://xn--bcher-kva.example"],
  ["https://lodge.example.org\\", "https://lodge.example.org"],
])("server_url_accepts %p", (url, normal) => {
  expect(serverUrl(url)).toBe(normal);
});
test("is_loopback_host_names_this_machine_only", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) expect(isLoopbackHost(host)).toBe(true);
  for (const host of ["lodge.example.org", "127.0.0.2", "::1", "LOCALHOST.example"])
    expect(isLoopbackHost(host)).toBe(false);
});
