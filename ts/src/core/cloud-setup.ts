// What a person sets in a Claude Code cloud environment so its sessions reach lodge at host; lodge
// sets none of it and none of it is a secret.
export function cloudSetupSteps(host: string): readonly string[] {
  return [
    `In the cloud environment's settings, add ${host} to the allowed domains.`,
    `Add a project token as the environment's network secret for ${host}; issue one on the lodge page under Agent tokens.`,
    "Every cloud session of the environment sends that token, and lodge tells them apart by the session ID it gives in each prompt.",
    "lodge sets neither the allowed domain nor the secret itself.",
  ];
}
