import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

interface Props {
  // The drawing's own size, from the layout.
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly children: ComponentChildren;
}
interface View {
  // How far in from the fit, 1 at the fit, and the drawing's point at the top left.
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}
const FIT: View = { zoom: 1, x: 0, y: 0 };
const MOST = 4;

// A drawing scaled to the width it has, never wider than its own size; it zooms in with the
// buttons or the wheel and is dragged to move around once zoomed.
export function FitSvg({ width, height, label, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(width);
  const [view, setView] = useState<View>(FIT);
  const drag = useRef<{ x: number; y: number; from: View } | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    // Read in the next frame, so that a scroll bar the new size brings does not loop the observer.
    let frame = 0;
    const watch = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      const next = Math.floor(entry?.contentRect.width ?? width);
      frame = requestAnimationFrame(() =>
        setRoom((was) => (Math.abs(was - next) > 1 ? next : was)),
      );
    });
    watch.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [width]);
  useEffect(() => setView(FIT), [width, height]);
  const fit = Math.min(1, room / Math.max(width, 1));
  const shown = { width: width / view.zoom, height: height / view.zoom };
  const clamp = (next: View): View => ({
    zoom: next.zoom,
    x: Math.min(Math.max(0, next.x), width - width / next.zoom),
    y: Math.min(Math.max(0, next.y), height - height / next.zoom),
  });
  const zoomTo = (zoom: number) => {
    const next = Math.min(MOST, Math.max(1, zoom));
    const middle = { x: view.x + shown.width / 2, y: view.y + shown.height / 2 };
    setView(
      clamp({
        zoom: next,
        x: middle.x - width / next / 2,
        y: middle.y - height / next / 2,
      }),
    );
  };
  const scale = fit * view.zoom;
  return (
    <div class="fit-svg" ref={box}>
      <div class="fit-svg-tools">
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in"
          onClick={() => zoomTo(view.zoom * 1.5)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={view.zoom === 1}
          onClick={() => zoomTo(view.zoom / 1.5)}
        >
          −
        </button>
        {view.zoom > 1 && (
          <button type="button" onClick={() => setView(FIT)}>
            Fit to the width
          </button>
        )}
      </div>
      <svg
        role="img"
        aria-label={label}
        width={width * fit}
        height={height * fit}
        viewBox={`${view.x} ${view.y} ${shown.width} ${shown.height}`}
        data-zoomed={view.zoom > 1 || undefined}
        onWheel={(event) => {
          if (!event.ctrlKey) return;
          event.preventDefault();
          zoomTo(view.zoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2));
        }}
        onPointerDown={(event) => {
          if (view.zoom === 1 || (event.target as Element).closest("button")) return;
          drag.current = { x: event.clientX, y: event.clientY, from: view };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const from = drag.current;
          if (!from) return;
          setView(
            clamp({
              zoom: from.from.zoom,
              x: from.from.x - (event.clientX - from.x) / scale,
              y: from.from.y - (event.clientY - from.y) / scale,
            }),
          );
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        {children}
      </svg>
    </div>
  );
}
