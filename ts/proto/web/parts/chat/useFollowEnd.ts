import { useEffect, useRef } from "preact/hooks";

// How near its end a log has to be to count as showing it.
const STICK = 48;

// Keeps a scrolling log at its end while it shows its end: content that grows is followed, and a
// log the person scrolled back stays where she left it. Give `box` to the scrolling element and
// `content` to the one element inside it that holds everything.
export function useFollowEnd<Box extends HTMLElement, Content extends HTMLElement>() {
  const box = useRef<Box>(null);
  const content = useRef<Content>(null);
  useEffect(() => {
    const log = box.current;
    if (!log || !content.current) return;
    let atEnd = true;
    // Where the log was last put by this hook; the scroll event that follows is not hers.
    let ownTop = -1;
    const toEnd = () => {
      log.scrollTop = log.scrollHeight;
      ownTop = log.scrollTop;
    };
    const onScroll = () => {
      if (log.scrollTop === ownTop) return;
      atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < STICK;
    };
    const grown = new ResizeObserver(() => {
      if (atEnd) toEnd();
    });
    grown.observe(content.current);
    grown.observe(log);
    log.addEventListener("scroll", onScroll, { passive: true });
    toEnd();
    return () => {
      grown.disconnect();
      log.removeEventListener("scroll", onScroll);
    };
  }, []);
  return { box, content };
}
