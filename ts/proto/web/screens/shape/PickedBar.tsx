import { X } from "lucide-preact";
import { usersOf, usesOf } from "../../../shared/shapeMap.ts";
import { useChatBox } from "../../parts/chat/chatBox.tsx";
import { SayAbout, useChatRefs } from "../../parts/chat/chatRefs.tsx";
import { type Pick, useShape } from "./context.ts";
import { nameRef, placeOf } from "./words.ts";

const HOW_WORDS = { uses: "uses", takes: "takes", returns: "returns" } as const;

// What is picked: a name with what it uses and what uses it, or a line; and the way to put a
// reference to it into the chat box.
export function PickedBar() {
  const { graph, pick, setPick } = useShape();
  const toChatBox = useChatBox();
  const refs = useChatRefs();
  if (!pick) return null;
  const nameOf = (key: string) => graph.names.get(key);
  const chip = (key: string, words?: string) => {
    const name = nameOf(key);
    if (!name) return null;
    return (
      <button
        type="button"
        key={key + (words ?? "")}
        class="shape-chip"
        title={placeOf(name)}
        onClick={() => setPick({ kind: "name", key })}
      >
        <code>{name.bare}</code>
        {words && <span class="meta"> {words}</span>}
      </button>
    );
  };
  const reference = refOf(pick, graph.names);
  const picked = pick.kind === "name" ? nameOf(pick.key) : null;
  const uses = pick.kind === "name" ? usesOf(graph, pick.key) : [];
  const users = pick.kind === "name" ? usersOf(graph, pick.key) : [];
  return (
    <div class="shape-picked">
      <p class="shape-picked-head">
        {picked ? (
          <>
            <code>{picked.name}</code> <span class="meta">{placeOf(picked)}</span>
          </>
        ) : (
          pick.kind === "line" && (
            <>
              {chip(pick.from)} <span class="meta">{pick.words}</span> {chip(pick.to)}
            </>
          )
        )}
        <button
          type="button"
          class="icon-btn"
          aria-label="Clear the pick"
          title="Clear the pick"
          onClick={() => setPick(null)}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </p>
      {picked?.text && <p class="meta">{picked.text}</p>}
      {pick.kind === "name" && (
        <dl class="shape-picked-links">
          <dt>Uses</dt>
          <dd>
            {uses.length === 0
              ? "nothing in the shape"
              : uses.map((line) =>
                  chip(line.to, line.how === "uses" ? undefined : `(${HOW_WORDS[line.how]} it)`),
                )}
          </dd>
          <dt>Used by</dt>
          <dd>
            {users.length === 0 ? "nothing in the shape" : users.map((line) => chip(line.from))}
          </dd>
        </dl>
      )}
      {reference &&
        (refs ? (
          <SayAbout
            about={{ key: `shape:${reference}`, label: "Shape of the code", text: reference }}
          />
        ) : (
          toChatBox && (
            <button type="button" class="btn btn-plain" onClick={() => toChatBox(reference)}>
              Say something about this
            </button>
          )
        ))}
    </div>
  );
}

function refOf(pick: Pick, names: ReturnType<typeof useShape>["graph"]["names"]) {
  if (pick.kind === "name") {
    const name = names.get(pick.key);
    return name ? nameRef(name) : null;
  }
  const from = names.get(pick.from);
  const to = names.get(pick.to);
  return from && to ? `${nameRef(from)} ${pick.words} ${nameRef(to)}` : null;
}
