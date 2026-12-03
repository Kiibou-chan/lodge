import { PanelRightClose, PanelRightOpen } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { recall, remember } from "../state/remembered.ts";
import { ChatRefsHolder, useChatRefs } from "./chat/chatRefs.tsx";

// Whether the chat column is folded to a strip, on every page that has one.
const FOLDED = "page-chat/folded";

type Tab = "page" | "chat";

interface Props {
  // The chat's name in the column's head, such as "Planning chat".
  readonly title: string;
  // How the chat's session stands, in the head and on the folded strip.
  readonly state: ComponentChildren;
  // Links beside the title, such as the chat's own address.
  readonly links?: ComponentChildren;
  // The chat itself: its entries and its box.
  readonly chat: ComponentChildren;
  // The page's own content.
  readonly children: ComponentChildren;
}
// A page with its chat as a column at the right that folds to a strip; on a narrow screen the
// chat is a tab beside the page. Anything on the page can put a reference into the chat's box.
export function PageWithChat(props: Props) {
  const [tab, setTab] = useState<Tab>("page");
  const fold = (value: boolean) => remember(FOLDED, value);
  return (
    <ChatRefsHolder onPut={() => fold(false)}>
      <Layout {...props} folded={recall(FOLDED, false)} onFold={fold} tab={tab} onTab={setTab} />
    </ChatRefsHolder>
  );
}

interface LayoutProps extends Props {
  readonly folded: boolean;
  readonly onFold: (folded: boolean) => void;
  readonly tab: Tab;
  readonly onTab: (tab: Tab) => void;
}
function Layout({ title, state, links, chat, children, folded, onFold, tab, onTab }: LayoutProps) {
  const held = useChatRefs()?.refs.length ?? 0;
  return (
    <div class="page-with-chat" data-folded={folded ? "" : undefined} data-tab={tab}>
      <div class="page-tabs" role="tablist" aria-label="Page or chat">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "page"}
          onClick={() => onTab("page")}
        >
          Page
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "chat"}
          onClick={() => onTab("chat")}
        >
          {title}
          {held > 0 && (
            <span class="count" title={`${held} in the chat box`}>
              {held}
            </span>
          )}
        </button>
      </div>
      <div class="page-with-chat-page">{children}</div>
      {/* The strip shows only while the column is folded on a wide screen. */}
      <aside class="page-chat-strip" aria-label={`${title}, folded`}>
        <button
          type="button"
          title={`Open the ${title.toLowerCase()}`}
          aria-label={`Open the ${title.toLowerCase()}`}
          onClick={() => onFold(false)}
        >
          <PanelRightOpen size={16} aria-hidden="true" />
        </button>
        <span class="page-chat-strip-title">{title}</span>
        {state}
      </aside>
      <aside class="page-chat" aria-label={title}>
        <header class="page-chat-head">
          <h2>{title}</h2>
          {state}
          {links}
          <button
            type="button"
            class="page-chat-fold"
            title={`Fold the ${title.toLowerCase()} away`}
            aria-label={`Fold the ${title.toLowerCase()} away`}
            onClick={() => onFold(true)}
          >
            <PanelRightClose size={16} aria-hidden="true" />
          </button>
        </header>
        {chat}
      </aside>
    </div>
  );
}
