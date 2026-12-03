// A box on the drawing, in the drawing's own coordinates.
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

// The curved line from one box to another: from the right side to the left side where the second
// stands to the right, and from the bottom to the top where it stands below, as on a narrow screen.
export function curve(from: Box, to: Box): string {
  if (to.left >= from.right - 1) {
    const [x1, y1] = [from.right, (from.top + from.bottom) / 2];
    const [x2, y2] = [to.left, (to.top + to.bottom) / 2];
    const bend = Math.max(24, (x2 - x1) / 2);
    return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
  }
  const [x1, y1] = [(from.left + from.right) / 2, from.bottom];
  const [x2, y2] = [(to.left + to.right) / 2, to.top];
  const bend = Math.max(16, (y2 - y1) / 2);
  return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`;
}
