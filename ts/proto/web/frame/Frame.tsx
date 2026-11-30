import type { ComponentChildren } from "preact";
import { LookSwitch } from "./LookSwitch.tsx";
import { Rail } from "./Rail.tsx";

export function Frame({ children }: { readonly children: ComponentChildren }) {
  return (
    <div class="frame">
      <Rail />
      <main class="main">{children}</main>
      <LookSwitch />
    </div>
  );
}
