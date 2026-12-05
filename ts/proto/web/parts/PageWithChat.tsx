import {
  ChevronDown,
  ChevronUp,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { useSearch } from "wouter-preact";
import { recall, remember } from "../state/remembered.ts";
import { ChatRefsHolder, useChatRefs } from "./chat/chatRefs.tsx";
import { type Drawer, type DrawerEvent, drawerAfter } from "./chatDrawer.ts";

// Whether the chat column is folded to a strip, on every page that has one.
const FOLDED = "page-chat/folded";
// Whether the chat stands in the middle with the page folded to a strip, on a wide screen.
const CENTRAL = "page-chat/central";
// The word in a page's address that asks for its chat to be open.
const CHAT_OPEN = "chat";
// Below this width the chat is a drawer at the lower edge; `pagechat.css` has the same width.
const NARROW = matchMedia("(max-width: 1100px)");

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(NARROW.matches);
  useEffect(() => {
    const changed = () => setNarrow(NARROW.matches);
    NARROW.addEventListener("change", changed);
    return () => NARROW.removeEventListener("change", changed);
  }, []);
  return narrow;
}

interface Props {
  // The chat's name in the column's head, such as "Planning chat".
  readonly title: string;
  // How the chat's session stands, in the head and on the folded strip.
  readonly state: ComponentChildren;
  // How much the chat holds; more of it while the chat is out of sight marks the chat as new.
  readonly holds: number;
  // Links in the column's head, to the other chats of the same plan.
  readonly links?: ComponentChildren;
  // The chat itself: its entries and its box.
  readonly chat: ComponentChildren;
  // What stands at the left and at the right of the chat while it is in the middle.
  readonly sides?: { readonly left: ComponentChildren; readonly right: ComponentChildren };
  // The page's own content.
  readonly children: ComponentChildren;
}
// A page with its chat as a column at the right that folds to a strip; on a narrow screen the
// chat is a drawer at the lower edge, over the page. On a wide screen the chat can take the
// middle instead, as a column of the width a chat of its own has, with the page folded to a strip. Anything on the page can put a reference
// into the chat's box, and an address with `?chat` opens the chat.
export function PageWithChat(props: Props) {
  const narrow = useNarrow();
  const asked = new URLSearchParams(useSearch()).has(CHAT_OPEN);
  const [drawer, setDrawer] = useState<Drawer>(asked ? "drawer" : "closed");
  const drawn = drawer !== "closed";
  const move = (event: DrawerEvent) => setDrawer((now) => drawerAfter(now, event));
  const folded = recall(FOLDED, false);
  const central = !narrow && recall(CENTRAL, false);
  const open = (value: boolean) => {
    if (narrow) move(value ? "open" : "close");
    else {
      remember(FOLDED, !value);
      if (!value) remember(CENTRAL, false);
    }
  };
  useEffect(() => {
    if (!asked) return;
    move("open");
    remember(FOLDED, false);
    // The word leaves the address, so that the same link opens a closed chat again.
    history.replaceState(history.state, "", location.pathname + location.hash);
    const entry = location.hash.slice(1);
    if (entry !== "")
      requestAnimationFrame(() =>
        document.getElementById(entry)?.scrollIntoView({ block: "nearest" }),
      );
  }, [asked]);
  const shown = narrow ? drawn : central || !folded;
  const [seen, setSeen] = useState(props.holds);
  useEffect(() => {
    if (shown) setSeen(props.holds);
  }, [shown, props.holds]);
  useEffect(() => {
    if (!narrow || !drawn) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") move("escape");
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [narrow, drawn]);
  return (
    <ChatRefsHolder onPut={() => open(true)}>
      <Layout
        {...props}
        shown={shown}
        onOpen={open}
        news={!shown && props.holds > seen}
        central={central}
        onCentral={(value) => remember(CENTRAL, value)}
        maximised={narrow && drawer === "maximised"}
        onMove={move}
      />
    </ChatRefsHolder>
  );
}

interface LayoutProps extends Props {
  readonly shown: boolean;
  readonly onOpen: (open: boolean) => void;
  // Whether the chat got more since it was last in sight.
  readonly news: boolean;
  // Whether the chat stands in the middle, with the page folded to a strip.
  readonly central: boolean;
  readonly onCentral: (central: boolean) => void;
  // Whether the drawer fills the screen above the rail, on a narrow screen.
  readonly maximised: boolean;
  readonly onMove: (event: DrawerEvent) => void;
}
function Layout(props: LayoutProps) {
  const {
    title,
    state,
    links,
    chat,
    sides,
    children,
    shown,
    onOpen,
    news,
    central,
    onCentral,
    maximised,
    onMove,
  } = props;
  const held = useChatRefs()?.refs.length ?? 0;
  const lower = title.toLowerCase();
  const mark = news && (
    <span
      class="page-chat-news"
      role="img"
      aria-label="New messages in the chat"
      title="New messages in the chat"
    />
  );
  return (
    <div
      class="page-with-chat"
      data-shown={shown ? "" : undefined}
      data-central={central ? "" : undefined}
      data-maximised={maximised ? "" : undefined}
      data-sides={central && sides ? "" : undefined}
    >
      {/* The strip of the page shows only while the chat stands in the middle. */}
      <aside class="page-strip" aria-label="Page, folded">
        <button
          type="button"
          title="Show the page beside the chat"
          aria-label="Show the page beside the chat"
          onClick={() => onCentral(false)}
        >
          <PanelLeftOpen size={16} aria-hidden="true" />
        </button>
        <span class="page-chat-strip-title">Page</span>
      </aside>
      <div class="page-with-chat-page">{children}</div>
      {/* The strip shows only while the column is folded on a wide screen. */}
      <aside class="page-chat-strip" aria-label={`${title}, folded`}>
        <button
          type="button"
          title={`Open the ${lower}`}
          aria-label={`Open the ${lower}`}
          onClick={() => onOpen(true)}
        >
          <PanelRightOpen size={16} aria-hidden="true" />
        </button>
        {mark}
        <span class="page-chat-strip-title">{title}</span>
        {state}
      </aside>
      {/* The bar shows only while the drawer is closed on a narrow screen. */}
      <button
        type="button"
        class="page-chat-bar"
        aria-expanded="false"
        onClick={() => onOpen(true)}
      >
        <ChevronUp size={16} aria-hidden="true" />
        <strong>Open the {lower}</strong>
        {mark}
        {state}
        {held > 0 && (
          <span class="count" title={`${held} in the chat box`}>
            {held}
          </span>
        )}
      </button>
      <aside class="page-chat" aria-label={title}>
        <header class="page-chat-head">
          <h2>{title}</h2>
          {state}
          {links}
          <button
            type="button"
            class="page-chat-central when-wide"
            title={central ? "Show the page beside the chat" : `Put the ${lower} in the middle`}
            aria-label={
              central ? "Show the page beside the chat" : `Put the ${lower} in the middle`
            }
            aria-pressed={central}
            onClick={() => onCentral(!central)}
          >
            {central ? (
              <Minimize2 size={16} aria-hidden="true" />
            ) : (
              <Maximize2 size={16} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            class="page-chat-maximise when-narrow"
            title={maximised ? `Restore the ${lower}` : `Maximise the ${lower}`}
            aria-pressed={maximised}
            onClick={() => onMove(maximised ? "restore" : "maximise")}
          >
            {maximised ? (
              <Minimize size={16} aria-hidden="true" />
            ) : (
              <Maximize size={16} aria-hidden="true" />
            )}
            {maximised ? "Restore" : "Maximise"}
          </button>
          <button
            type="button"
            class="page-chat-fold"
            title={`Fold the ${lower} away`}
            aria-label={`Fold the ${lower} away`}
            onClick={() => onOpen(false)}
          >
            <PanelRightClose class="when-wide" size={16} aria-hidden="true" />
            <ChevronDown class="when-narrow" size={16} aria-hidden="true" />
          </button>
        </header>
        {central && sides && (
          <aside class="chat-side chat-outline" aria-label={`Outline of the ${lower}`}>
            {sides.left}
          </aside>
        )}
        {chat}
        {central && sides && (
          <aside
            class="chat-side chat-recorded"
            aria-label={`Settled in the talks of the ${lower}`}
          >
            {sides.right}
          </aside>
        )}
      </aside>
    </div>
  );
}
