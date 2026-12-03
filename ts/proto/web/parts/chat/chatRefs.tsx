import { MessageSquarePlus } from "lucide-preact";
import { type ComponentChildren, createContext } from "preact";
import { useContext, useState } from "preact/hooks";

// Something on a page the author points the chat beside it at: a contract line, a row, a
// decision, a name of the code. `label` is the chip's few words in sentence case, `text` the
// thing itself, and `id` what the session finds it by, where it has one.
export interface ChatRef {
  readonly key: string;
  readonly label: string;
  readonly text: string;
  readonly id?: string;
}

interface Refs {
  readonly refs: readonly ChatRef[];
  readonly put: (ref: ChatRef) => void;
  readonly drop: (key: string) => void;
  readonly clear: () => void;
}
const RefsContext = createContext<Refs | null>(null);

interface HolderProps {
  // Called as a reference is put in, so that a folded chat can open.
  readonly onPut: () => void;
  readonly children: ComponentChildren;
}
// Holds the references put into the chat box of a page with its chat in it, until they are sent.
export function ChatRefsHolder({ onPut, children }: HolderProps) {
  const [refs, setRefs] = useState<readonly ChatRef[]>([]);
  const value: Refs = {
    refs,
    put: (ref) => {
      setRefs((held) => (held.some((each) => each.key === ref.key) ? held : [...held, ref]));
      onPut();
    },
    drop: (key) => setRefs((held) => held.filter((each) => each.key !== key)),
    clear: () => setRefs([]),
  };
  return <RefsContext.Provider value={value}>{children}</RefsContext.Provider>;
}

// The references of the page's chat box; null where the page has no chat beside it.
export const useChatRefs = (): Refs | null => useContext(RefsContext);

// A message as the session reads it: a line for each reference, then what the author wrote.
export function withRefs(refs: readonly ChatRef[], text: string): string {
  if (refs.length === 0) return text;
  const lines = refs.map((ref) => {
    const named = ref.label.charAt(0).toLowerCase() + ref.label.slice(1);
    return `About ${named}${ref.id === undefined ? "" : ` (${ref.id})`}: “${ref.text}”`;
  });
  return `${lines.join("\n")}\n\n${text}`;
}

// The button that puts a thing into the chat box beside the page; nothing where there is no chat.
export function SayAbout({ about }: { readonly about: ChatRef }) {
  const refs = useChatRefs();
  if (!refs) return null;
  const put = refs.refs.some((each) => each.key === about.key);
  return (
    <button
      type="button"
      class="say-about"
      disabled={put}
      title={put ? "In the chat box" : undefined}
      onClick={() => refs.put(about)}
    >
      <MessageSquarePlus size={13} aria-hidden="true" />
      {put ? "In the chat box" : "Say something about this"}
    </button>
  );
}

// The references waiting in the chat box, each a chip that can be taken out before sending.
export function RefChips() {
  const refs = useChatRefs();
  if (!refs || refs.refs.length === 0) return null;
  return (
    <ul class="ref-chips" aria-label="What the message is about">
      {refs.refs.map((ref) => (
        <li key={ref.key} class="ref-chip" title={ref.text}>
          <span class="ref-chip-label">{ref.label}</span>
          <span class="ref-chip-text">{ref.text}</span>
          <button
            type="button"
            aria-label={`Take ${ref.label} out of the message`}
            title={`Take ${ref.label} out of the message`}
            onClick={() => refs.drop(ref.key)}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}
