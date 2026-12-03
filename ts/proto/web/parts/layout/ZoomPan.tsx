import { Maximize2, ZoomIn, ZoomOut } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { boxHeight, fitScale, fitted, kept, type View, zoomedAt } from "./zoom.ts";

const STEP = 1.25;
// What a press or a drag starts on without moving the drawing.
const ACTIVE = "button, a, input, [role=button]";

interface Props {
  // The drawing's own size, at scale 1.
  readonly width: number;
  readonly height: number;
  readonly label: string;
  // Definitions the drawing refers to, such as markers, outside the moved group.
  readonly defs?: ComponentChildren;
  readonly children: ComponentChildren;
}
// A drawing that fits the width it has, and that zooms with the buttons or Ctrl and the wheel,
// and moves by dragging. Zoomed in, the box grows in height before the drawing moves inside it.
export function ZoomPan({ width, height, label, defs, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [chosen, setChosen] = useState<View | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const watch = new ResizeObserver(() => setRoom(element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  const drawing = { width, height };
  const least = Math.min(fitScale(drawing, room), 0.5);
  const tall = boxHeight(drawing, chosen?.scale ?? fitScale(drawing, room), window.innerHeight);
  const view = chosen ? kept(chosen, drawing, { width: room, height: tall }) : fitted(drawing, room);
  const latest = useRef({ view, least });
  latest.current = { view, least };

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      const { view: now, least: low } = latest.current;
      setChosen(zoomedAt(now, event.deltaY < 0 ? STEP : 1 / STEP, point, low));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);

  const drag = useRef<{ x: number; y: number; from: View } | null>(null);
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest(ACTIVE)) return;
    drag.current = { x: event.clientX, y: event.clientY, from: view };
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    setChosen({
      ...start.from,
      x: start.from.x + event.clientX - start.x,
      y: start.from.y + event.clientY - start.y,
    });
  };
  const centre = { x: room / 2, y: tall / 2 };
  const zoom = (by: number) => setChosen(zoomedAt(view, by, centre, least));
  return (
    <div class="zoom-pan">
      <div class="zoom-tools">
        <button
          type="button"
          class="icon-btn"
          aria-label="Zoom out"
          title="Zoom out"
          onClick={() => zoom(1 / STEP)}
        >
          <ZoomOut size={14} aria-hidden="true" />
        </button>
        <span class="meta zoom-at">{Math.round(view.scale * 100)}%</span>
        <button
          type="button"
          class="icon-btn"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={() => zoom(STEP)}
        >
          <ZoomIn size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          class="btn btn-quiet"
          disabled={chosen === null}
          onClick={() => setChosen(null)}
        >
          <Maximize2 size={13} aria-hidden="true" /> Fit
        </button>
      </div>
      <div
        ref={box}
        class="zoom-box"
        data-dragging={drag.current ? "" : undefined}
        style={{ height: `${tall}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {room > 0 && (
          <svg width={room} height={tall} aria-label={label} role="group">
            {defs && <defs>{defs}</defs>}
            <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>{children}</g>
          </svg>
        )}
      </div>
    </div>
  );
}
