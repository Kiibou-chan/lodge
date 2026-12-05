import { type CodeStyle, codeStyle } from "../../../../shared/shapeCode.ts";
import { readSettings } from "../../../api/settings.ts";
import { useLoad } from "../../../parts/useLoad.ts";
import { styleOfSettings } from "./style.ts";

// How the project writes the shape of the code, from its settings; plain words while they load, so
// that no other language shows first, and the language's own where they could not be read.
export function useCodeStyle(project: string): CodeStyle {
  const loaded = useLoad(() => readSettings({ project }), [project]);
  if (loaded.data) return styleOfSettings(loaded.data.values);
  return loaded.error ? codeStyle(null, null, null) : codeStyle("plain", null, null);
}
