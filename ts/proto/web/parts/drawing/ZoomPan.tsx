import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { Button } from "../Button.tsx";

interface View {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}
interface Props {
  // The room the drawing has across, and the drawing's own size.
  readonly room: number;
  readonly width: number;
  readonly height: number;
  readonly children: ComponentChildren;
}

const STEP = 1.25;
const MOST = 3;
const LEAST = 0.15;
const DRAG = 4;

// Where the drawing may be moved to: while it is larger than the room, its edges stay at or beyond
// the room's; while it is smaller, it stays inside.
const clamped = (at: number, drawing: number, room: number) =>
  Math.min(Math.max(at, Math.min(0, room - drawing)), Math.max(0, room - drawing));

// A drawing scaled to fit the room it has across, which can be zoomed and moved: buttons, Ctrl or
// Cmd and the wheel, and dragging.
export function ZoomPan({ room, width, height, children }: Props) {
  const fit = Math.min(1, room / width);
  const high = Math.ceil(height * fit);
  const [view, setView] = useState<View | null>(null);
  const drag = useRef<{ x: number; y: number; from: View; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const now = view ?? { scale: fit, x: 0, y: 0 };
  const zoomTo = (scale: number, about: { x: number; y: number }) => {
    const next = Math.min(MOST, Math.max(Math.min(LEAST, fit), scale));
    const ratio = next / now.scale;
    setView({
      scale: next,
      x: clamped(about.x - (about.x - now.x) * ratio, width * next, room),
      y: clamped(about.y - (about.y - now.y) * ratio, height * next, high),
    });
  };
  const centre = { x: room / 2, y: high / 2 };
  return (
    <div class="zoom-pan">
      <div class="zoom-controls">
        <Button variant="quiet" onClick={() => zoomTo(now.scale * STEP, centre)}>
          Zoom in
        </Button>
        <Button variant="quiet" onClick={() => zoomTo(now.scale / STEP, centre)}>
          Zoom out
        </Button>
        <Button variant="quiet" onClick={() => setView(null)}>
          Fit to the width
        </Button>
        <span class="meta">Drag to move, Ctrl and the wheel to zoom.</span>
      </div>
      <div
        class="zoom-view"
        data-zoomed={view ? "" : undefined}
        style={{ height: `${high}px` }}
        onPointerDown={(event) => {
          if (event.button === 0)
            drag.current = { x: event.clientX, y: event.clientY, from: now, moved: false };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (!start.moved && Math.hypot(dx, dy) < DRAG) return;
          if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId);
          start.moved = true;
          setView({
            scale: start.from.scale,
            x: clamped(start.from.x + dx, width * start.from.scale, room),
            y: clamped(start.from.y + dy, height * start.from.scale, high),
          });
        }}
        onPointerUp={() => {
          if (drag.current?.moved) {
            swallow.current = true;
            setTimeout(() => {
              swallow.current = false;
            }, 0);
          }
          drag.current = null;
        }}
        onClickCapture={(event) => {
          if (swallow.current) event.stopPropagation();
        }}
        onWheel={(event) => {
          if (!event.ctrlKey && !event.metaKey) return;
          event.preventDefault();
          const box = event.currentTarget.getBoundingClientRect();
          zoomTo(now.scale * (event.deltaY < 0 ? STEP : 1 / STEP), {
            x: event.clientX - box.left,
            y: event.clientY - box.top,
          });
        }}
      >
        <div
          class="zoom-content"
          style={{
            width: `${width}px`,
            height: `${height}px`,
            transform: `translate(${now.x}px, ${now.y}px) scale(${now.scale})`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
