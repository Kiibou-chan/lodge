import { signal } from "@preact/signals";
import { call } from "../api/client.ts";

export const person = signal<string | null>(null);

export async function loadPerson(): Promise<void> {
  const me = await call<{ signedIn: boolean; person?: string }>("me");
  person.value = me.signedIn ? (me.person ?? null) : null;
}
