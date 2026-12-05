import type { ScopeValue } from "../../api/settings.ts";

// Whether the build of the scope runs without the author, as its own setting or the one above says.
// Builds then run every command without asking, whatever the command setting says.
export const buildsWithoutMe = (values: Readonly<Record<string, ScopeValue>>) => {
  const saved = values["build.without"];
  return (saved?.own ?? saved?.above.value) === "on";
};
