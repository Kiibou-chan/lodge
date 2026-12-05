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
  // Set where the drawing starts fitted to the room, and stays fitted as the room changes until
  // the person zooms or moves it.
  readonly fitted?: boolean;
  readonly children: ComponentChildren;
}

const STEP = 1.25;
const MOST = 3;
const LEAST = 0.15;
const DRAG = 4;
// The share of the window's height a zoomed drawing's box grows to.
const TALLEST = 0.75;

// Where the drawing may be moved to: while it is larger than the room, its edges stay at or beyond
// the room's; while it is smaller, it stays inside.
const clamped = (at: number, drawing: number, room: number) =>
  Math.min(Math.max(at, Math.min(0, room - drawing)), Math.max(0, room - drawing));

// A drawing at full size, with no controls where it fits. A wider one starts at full size, at its
// left edge, or fitted to the width where `fitted` is set, and then follows the room until it is
// moved or zoomed. It can be moved by dragging, zoomed with the buttons or with Ctrl or Cmd and the
// wheel, and fitted to the width. Zoomed in, the box grows
// in height up to most of the window before the drawing moves inside it.
export function ZoomPan({ room, width, height, fitted = false, children }: Props) {
  const fit = room > 0 ? Math.min(1, room / width) : 1;
  const wide = fit < 1;
  const full = Math.ceil(height);
  const highAt = (scale: number) =>
    Math.round(
      Math.max(
        height * fit,
        Math.min(height * scale, Math.max(full, window.innerHeight * TALLEST)),
      ),
    );
  const [view, setView] = useState<View | null>(null);
  const high = view ? highAt(view.scale) : fitted ? Math.ceil(height * fit) : full;
  const drag = useRef<{ x: number; y: number; from: View; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const now = view ?? { scale: fitted ? fit : 1, x: 0, y: 0 };
  const moveTo = (x: number, y: number, scale: number) =>
    setView({
      scale,
      x: clamped(x, width * scale, room),
      y: clamped(y, height * scale, highAt(scale)),
    });
  const zoomTo = (scale: number, about: { x: number; y: number }) => {
    const next = Math.min(MOST, Math.max(Math.min(LEAST, fit), scale));
    const ratio = next / now.scale;
    moveTo(about.x - (about.x - now.x) * ratio, about.y - (about.y - now.y) * ratio, next);
  };
  const centre = { x: room / 2, y: high / 2 };
  return (
    <div class="zoom-pan">
      {wide && (
        <div class="zoom-controls">
          <Button variant="quiet" onClick={() => zoomTo(now.scale * STEP, centre)}>
            Zoom in
          </Button>
          <Button variant="quiet" onClick={() => zoomTo(now.scale / STEP, centre)}>
            Zoom out
          </Button>
          <Button
            variant="quiet"
            onClick={() => setView(fitted ? null : { scale: fit, x: 0, y: 0 })}
          >
            Fit to the width
          </Button>
          <span class="meta">Drag to move it.</span>
        </div>
      )}
      <div
        class="zoom-view"
        data-wide={wide ? "" : undefined}
        data-zoomed={view ? "" : undefined}
        style={{ height: `${high}px` }}
        onPointerDown={(event) => {
          if (wide && event.button === 0)
            drag.current = { x: event.clientX, y: event.clientY, from: now, moved: false };
        }}
        onPointerMove={(event) => {
          const begun = drag.current;
          if (!begun) return;
          const dx = event.clientX - begun.x;
          const dy = event.clientY - begun.y;
          if (!begun.moved && Math.hypot(dx, dy) < DRAG) return;
          if (!begun.moved) event.currentTarget.setPointerCapture(event.pointerId);
          begun.moved = true;
          moveTo(begun.from.x + dx, begun.from.y + dy, begun.from.scale);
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
          if (!wide) return;
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            const box = event.currentTarget.getBoundingClientRect();
            zoomTo(now.scale * (event.deltaY < 0 ? STEP : 1 / STEP), {
              x: event.clientX - box.left,
              y: event.clientY - box.top,
            });
          } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
            event.preventDefault();
            moveTo(now.x - event.deltaX, now.y, now.scale);
          }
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
