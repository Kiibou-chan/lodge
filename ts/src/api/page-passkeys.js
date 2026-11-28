function decode(text) {
  const base64 = text.replace(/-/gu, "+").replace(/_/gu, "/");
  return Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
}
function encode(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/u, "");
}
function credentialJSON(credential) {
  const response = credential.response;
  const fields = {};
  for (const name of [
    "clientDataJSON",
    "attestationObject",
    "authenticatorData",
    "signature",
    "userHandle",
  ]) {
    if (name in response) fields[name] = response[name] === null ? null : encode(response[name]);
  }
  if (response.getTransports) fields.transports = response.getTransports();
  return {
    id: credential.id,
    rawId: encode(credential.rawId),
    type: credential.type,
    response: fields,
    clientExtensionResults: credential.getClientExtensionResults(),
    authenticatorAttachment: credential.authenticatorAttachment,
  };
}
async function register(setupCode) {
  const options = await result(api.registerOptions({ setupCode }));
  options.challenge = decode(options.challenge);
  options.user.id = decode(options.user.id);
  options.excludeCredentials = (options.excludeCredentials ?? []).map((entry) => ({
    ...entry,
    id: decode(entry.id),
  }));
  const credential = await navigator.credentials.create({ publicKey: options });
  if (!credential) throw new Error("No passkey was created.");
  await result(api.register({ setupCode, response: credentialJSON(credential) }));
  byId("setup-code").value = "";
  await refresh();
}
async function signIn() {
  const options = await result(api.signInOptions());
  options.challenge = decode(options.challenge);
  options.allowCredentials = (options.allowCredentials ?? []).map((entry) => ({
    ...entry,
    id: decode(entry.id),
  }));
  const credential = await navigator.credentials.get({ publicKey: options });
  if (!credential) throw new Error("No passkey was supplied.");
  await result(api.signIn({ response: credentialJSON(credential) }));
  await refresh();
}
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function passkeyListeners() {
  byId("register").addEventListener(
    "submit",
    action(() => register(byId("setup-code").value)),
  );
  byId("sign-in").addEventListener("click", action(signIn));
  byId("add-passkey").addEventListener(
    "click",
    action(() => register(null)),
  );
}
