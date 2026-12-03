// How a drawing sits in the box that shows it: its scale, and where its top left is in the box.
export interface View {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}
interface Size {
  readonly width: number;
  readonly height: number;
}

const MAX_SCALE = 2;
// The box grows with the drawing, up to this share of the window's height, before it pans.
const TALLEST = 0.75;
const LOWEST = 120;

// The scale at which the drawing fills the box's width, never larger than its own size.
export const fitScale = (drawing: Size, width: number) =>
  drawing.width <= 0 || width <= 0 ? 1 : Math.min(1, width / drawing.width);

// The drawing fitted to the width, centred where it is narrower.
export function fitted(drawing: Size, width: number): View {
  const scale = fitScale(drawing, width);
  return { scale, x: Math.max(0, (width - drawing.width * scale) / 2), y: 0 };
}

// The box's height for a view: the drawing's height at that scale, within limits.
export const boxHeight = (drawing: Size, scale: number, window: number) =>
  Math.round(Math.max(LOWEST, Math.min(drawing.height * scale, window * TALLEST)));

// Keeps some of the drawing in the box: it cannot be moved further than its own size out.
export function kept(view: View, drawing: Size, box: Size): View {
  const clamp = (at: number, own: number, room: number) => {
    const low = Math.min(0, room - own);
    const high = Math.max(0, room - own);
    return Math.min(high, Math.max(low, at));
  };
  return {
    scale: view.scale,
    x: clamp(view.x, drawing.width * view.scale, box.width),
    y: clamp(view.y, drawing.height * view.scale, box.height),
  };
}

// The view zoomed by `by` around a point of the box, which stays where it is.
export function zoomedAt(view: View, by: number, point: { x: number; y: number }, least: number) {
  const scale = Math.min(MAX_SCALE, Math.max(least, view.scale * by));
  const ratio = scale / view.scale;
  return {
    scale,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  };
}
