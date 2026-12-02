import { Eye, EyeOff, Settings } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Link } from "wouter-preact";
import type { Followed } from "../../api/chat.ts";
import { PREFERENCES_PATH, PreferenceIcon } from "../../parts/preferences.ts";
import { preferenceMarks } from "../../state/prefs.ts";

// A small mark on something a working preference shaped, by the session's own account. It opens
// a menu that offers to show the sentence, to open it in Settings, and to hide these marks.
// Nothing where the session named no preference, or where she has hidden the marks.
export function FollowedMark({ follows }: { readonly follows: Followed | null }) {
  const [shown, setShown] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      // The path, since a click inside may have replaced what was clicked.
      if (menu.current && !event.composedPath().includes(menu.current)) menu.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  if (!follows || preferenceMarks.value === "hidden") return null;
  return (
    <details
      class="followed"
      ref={menu}
      onToggle={(event) => {
        if (!event.currentTarget.open) setShown(false);
      }}
    >
      <summary
        class="followed-mark"
        aria-label="A working preference applied here"
        title="A working preference applied here"
      >
        <PreferenceIcon size={13} aria-hidden="true" />
      </summary>
      <div class="followed-menu">
        {shown ? (
          <p class="followed-shown">
            The session says it followed: “{follows.text}”{" "}
            <span class="meta">
              · {follows.scope === "all" ? "For all projects" : "For this project"}
            </span>
          </p>
        ) : (
          <button type="button" class="followed-item" onClick={() => setShown(true)}>
            <Eye size={14} aria-hidden="true" />
            Show the preference
          </button>
        )}
        <Link class="followed-item" href={PREFERENCES_PATH}>
          <Settings size={14} aria-hidden="true" />
          Open in Settings
        </Link>
        <button
          type="button"
          class="followed-item"
          onClick={() => {
            preferenceMarks.value = "hidden";
          }}
        >
          <EyeOff size={14} aria-hidden="true" />
          Hide these icons
        </button>
      </div>
    </details>
  );
}
