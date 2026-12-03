// elkjs's interface without its layout code, behind the types in elkApi.d.ts: its own
// declarations do not pass this repository's strict settings. The layout runs in a worker that
// the server serves at /elk-worker.js.
export { default } from "elkjs/lib/elk-api.js";
