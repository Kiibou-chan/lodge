import { render } from "preact";
import { App } from "./app.tsx";
import { applyPrefs } from "./state/prefs.ts";

applyPrefs();
render(<App />, document.getElementById("app") as HTMLElement);
