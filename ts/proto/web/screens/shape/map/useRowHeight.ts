import { useEffect, useState } from "preact/hooks";
import { ROW, TOUCH_ROW } from "./folderLayout.ts";

const TOUCH = "(hover: none), (max-width: 760px)";

// The height of a row of the map: tall enough to hit where hover is not available and on a narrow
// screen, a line of text otherwise.
export function useRowHeight() {
  const [touch, setTouch] = useState(() => window.matchMedia(TOUCH).matches);
  useEffect(() => {
    const query = window.matchMedia(TOUCH);
    const read = () => setTouch(query.matches);
    query.addEventListener("change", read);
    read();
    return () => query.removeEventListener("change", read);
  }, []);
  return touch ? TOUCH_ROW : ROW;
}
