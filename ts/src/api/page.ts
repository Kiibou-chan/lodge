import bundle from "./page.html" with { type: "text" };
// @ts-expect-error TypeScript resolves ./page.js to page.ts, which has the same stem.
import script from "./page.js" with { type: "text" };
import passkeys from "./page-passkeys.js" with { type: "text" };
import sessions from "./page-sessions.js" with { type: "text" };

import steps from "./page-steps.js" with { type: "text" };

const PAGE = bundle as unknown as string;
// One script in four parts; the last, page.js, runs the page once every function is declared.
const SCRIPT: string = [passkeys, sessions, steps, script].join("\n");

export { PAGE, SCRIPT };
