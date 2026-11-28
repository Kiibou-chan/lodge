import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

function hash(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text)));
}
export function serverKey(token: string): string {
  return hash(`lodge server key:${token}`);
}
export function runnerKey(token: string): string {
  return hash(`lodge runner key:${token}`);
}
export function keyCheck(runnerKeyHex: string): string {
  return hash(runnerKeyHex);
}
export function proof(keyHex: string, text: string): string {
  return bytesToHex(hmac(sha256, utf8ToBytes(keyHex), utf8ToBytes(text)));
}
export function sameText(a: string, b: string): boolean {
  let differ = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    differ |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return differ === 0;
}
