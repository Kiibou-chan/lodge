import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Button } from "../Button.tsx";

const STEP = 1.25;
const MOST = 2;
// How tall the frame grows while zoomed in, in pixels, where the drawing fitted lower.
const TALL = 480;

interface Props {
  // The drawing's own size; its children are placed in it from the top left.
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly children: ComponentChildren;
}
// A drawing scaled to fit the width it has, never larger than its own size, with buttons to zoom
// in and out and back to fit; once zoomed in further than fits, it is moved by dragging an empty
// spot.
export function ZoomFit({ width, height, label, children }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; from: { x: number; y: number } } | null>(null);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const watcher = new ResizeObserver(() => setRoom(element.clientWidth));
    watcher.observe(element);
    setRoom(element.clientWidth);
    return () => watcher.disconnect();
  }, []);
  const fit = width > 0 && room > 0 ? Math.min(1, room / width) : 1;
  const scale = zoom ?? fit;
  const tall = (at: number) => Math.min(height * at, Math.max(height * fit, TALL));
  // Keeps the drawing over the frame: it never moves past its own edges.
  const bounded = (x: number, y: number, at = scale) => ({
    x: Math.min(0, Math.max(room - width * at, x)),
    y: Math.min(0, Math.max(tall(at) - height * at, y)),
  });
  const zoomTo = (next: number | null) => {
    const at = next ?? fit;
    setZoom(next);
    setShift(bounded(shift.x, shift.y, at));
  };
  const zoomed = scale > fit + 0.001;
  return (
    <div class="zoom-fit">
      <div
        class="zoom-fit-frame"
        ref={frame}
        style={{ height: `${tall(scale)}px` }}
        data-moves={zoomed ? "" : undefined}
        onPointerDown={(event) => {
          if (!zoomed || (event.target as Element).closest("a, button")) return;
          drag.current = { x: event.clientX, y: event.clientY, from: shift };
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const from = drag.current;
          if (from)
            setShift(
              bounded(from.from.x + event.clientX - from.x, from.from.y + event.clientY - from.y),
            );
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <div
          class="zoom-fit-drawing"
          role="img"
          aria-label={label}
          style={{
            width: `${width}px`,
            height: `${height}px`,
            transform: `translate(${shift.x}px, ${shift.y}px) scale(${scale})`,
          }}
        >
          {children}
        </div>
      </div>
      <p class="zoom-fit-tools">
        <Button variant="quiet" disabled={scale >= MOST} onClick={() => zoomTo(scale * STEP)}>
          Zoom in
        </Button>
        <Button variant="quiet" disabled={scale <= fit / 2} onClick={() => zoomTo(scale / STEP)}>
          Zoom out
        </Button>
        <Button variant="quiet" disabled={zoom === null} onClick={() => zoomTo(null)}>
          Fit to the width
        </Button>
      </p>
    </div>
  );
}
