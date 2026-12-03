// Edges laid out by elkjs as SVG paths.
import type { EdgeRoute, Point } from "../layout/elk.ts";

const f = (n: number) => n.toFixed(1);
const at = (point: Point) => `${f(point.x)} ${f(point.y)}`;
// A smooth curve through the points of a route (Catmull-Rom, as cubic curves).
function through(points: readonly Point[]): string {
  const kept = points.filter(
    (point, index) =>
      index === 0 || point.x !== points[index - 1]?.x || point.y !== points[index - 1]?.y,
  );
  const first = kept[0];
  if (!first) return "";
  let d = `M ${at(first)}`;
  for (let index = 1; index < kept.length; index += 1) {
    const [a, b, c, e] = [
      kept[index - 2] ?? kept[index - 1],
      kept[index - 1],
      kept[index],
      kept[index + 1] ?? kept[index],
    ];
    if (!a || !b || !c || !e) continue;
    const one = { x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6 };
    const two = { x: c.x - (e.x - b.x) / 6, y: c.y - (e.y - b.y) / 6 };
    d += ` C ${at(one)}, ${at(two)}, ${at(c)}`;
  }
  return d;
}

// A route as an SVG path: elkjs's spline routes come as cubic curves, their bends in threes; any
// other route is drawn as a smooth curve through its points.
export function pathOf(routes: readonly EdgeRoute[]): string {
  return routes
    .map((route) => {
      const points = [...route.bends, route.end];
      if (points.length % 3 !== 0) return through([route.start, ...points]);
      let d = `M ${at(route.start)}`;
      for (let index = 0; index < points.length; index += 3)
        d += ` C ${points
          .slice(index, index + 3)
          .map(at)
          .join(", ")}`;
      return d;
    })
    .join(" ");
}
