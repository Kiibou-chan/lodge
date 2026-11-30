import { useScope } from "../../state/scope.ts";
import { MarkEditor } from "./MarkEditor.tsx";

// Settings of the project that is open; the account's own settings are not built here.
export function SettingsScreen() {
  const scope = useScope();
  return (
    <section class="screen settings">
      <header class="screen-head">
        <h1>Settings</h1>
      </header>
      <div class="settings-body">
        {scope ? (
          <MarkEditor project={scope} />
        ) : (
          <p class="empty">Open a project to set its mark.</p>
        )}
        <p class="meta">
          Passkeys, agent tokens, and machines, as the built page has them, are not in the
          prototype.
        </p>
      </div>
    </section>
  );
}
