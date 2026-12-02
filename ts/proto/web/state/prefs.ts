import { effect, signal } from "@preact/signals";

export const LOOKS = ["paper", "console", "soft"] as const;
export const SCHEMES = ["system", "light", "dark"] as const;
export type Look = (typeof LOOKS)[number];
export type Scheme = (typeof SCHEMES)[number];

const stored = <T extends string>(key: string, allowed: readonly T[], fallback: T): T => {
  const value = localStorage.getItem(key) as T | null;
  return value !== null && allowed.includes(value) ? value : fallback;
};

export const look = signal<Look>(stored("lodge.look", LOOKS, "console"));
export const scheme = signal<Scheme>(stored("lodge.scheme", SCHEMES, "system"));
// Whether a chat marks what a working preference shaped.
export const MARKS = ["shown", "hidden"] as const;
export const preferenceMarks = signal<(typeof MARKS)[number]>(
  stored("lodge.preference-marks", MARKS, "shown"),
);

// A look is a set of CSS variables selected by these two attributes on the root element.
export function applyPrefs(): void {
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const root = document.documentElement;
    root.dataset["look"] = look.value;
    root.dataset["scheme"] =
      scheme.value === "system" ? (dark.matches ? "dark" : "light") : scheme.value;
    localStorage.setItem("lodge.look", look.value);
    localStorage.setItem("lodge.scheme", scheme.value);
    localStorage.setItem("lodge.preference-marks", preferenceMarks.value);
  };
  effect(apply);
  dark.addEventListener("change", apply);
}
