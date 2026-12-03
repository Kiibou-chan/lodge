import { type ComponentChildren, createContext } from "preact";
import { useContext } from "preact/hooks";
import { recall, remember } from "../../state/remembered.ts";
import { useRememberedName } from "../Memory.tsx";

// Adds a text to the end of what is written in the chat box, and puts the cursor there.
type AddToChatBox = (text: string) => void;
const Here = createContext<AddToChatBox | null>(null);

// Lets the parts inside add text to the chat box of the chat they are in. Stands inside the
// chat's `Memory`, where `ChatField` keeps what is written.
export function ChatBoxHere({ children }: { readonly children: ComponentChildren }) {
  const name = useRememberedName("draft/chat");
  const add = (text: string) => {
    const before = recall(name, "");
    remember(name, before.trim() === "" ? text : `${before.trimEnd()} ${text}`);
    const field = document.querySelector<HTMLTextAreaElement>(".chat-field textarea");
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(field.value.length, field.value.length);
    });
  };
  return <Here.Provider value={add}>{children}</Here.Provider>;
}

// The way to add text to the chat box; null outside a chat.
export const useChatBox = (): AddToChatBox | null => useContext(Here);
