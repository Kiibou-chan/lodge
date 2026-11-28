// What a person sets up so a Claude Code cloud environment's sessions reach lodge at hostname, on
// port when it is not the scheme's default ("" for none): steps to take, then notes. None of it is
// a secret, and lodge does none of it.
export function cloudSetup(
  hostname: string,
  port: string,
): { readonly steps: readonly string[]; readonly notes: readonly string[] } {
  return {
    steps: [
      "Install lodge in the cloud environment's setup, so the cloud machine has lodge on its PATH; the session's hooks run lodge hook stop.",
      "Commit the hook settings that lodge hook settings prints to the repository's .claude/settings.json, and a .lodge.toml naming this server and the project.",
      `In the cloud environment's settings, add ${hostname} to the allowed domains${port === "" ? "" : `; lodge listens there on port ${port}`}.`,
      `Add a project token, issued on the lodge page under Agent tokens, as the environment's network secret for ${hostname}, sent as the header Authorization: Bearer and the token; that a network secret reaches lodge in this form is not yet checked.`,
    ],
    notes: [
      "lodge tells the cloud sessions apart by their Claude Code session ID, which it read when it started each one.",
      "lodge sets none of this itself.",
    ],
  };
}
