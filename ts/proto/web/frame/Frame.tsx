import type { ComponentChildren } from "preact";
import { Rail } from "./Rail.tsx";

export function Frame({ children }: { readonly children: ComponentChildren }) {
  return (
    <div class="frame">
      <Rail />
      <main class="main">{children}</main>
    </div>
  );
}
