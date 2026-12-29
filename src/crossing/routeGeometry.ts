type Point = { x: number; y: number }

// A direct route that crosses another dock must remain visually distinct from
// the two adjacent routes; preserve the rule graph and route around the dock.
export function routeGeometry(points: Point[], from: number, to: number, bulge: number) {
  const a = points[from]
  const b = points[to]
  const dx = b.x - a.x
  const dy = b.y - a.y
  const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const overlaps = points.some((p, i) => {
    if (i === from || i === to) return false
    const cross = (p.x - a.x) * dy - (p.y - a.y) * dx
    const inside = (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y) < 0
    return Math.abs(cross) < 0.001 && inside
  })
  if (!overlaps)
    return { path: 'M' + a.x + ' ' + a.y + ' L' + b.x + ' ' + b.y, center: middle, bypass: false }
  const len = Math.hypot(dx, dy)
  const nx = dy / len
  const ny = -dx / len
  const cx = (Math.min(...points.map((p) => p.x)) + Math.max(...points.map((p) => p.x))) / 2
  const cy = (Math.min(...points.map((p) => p.y)) + Math.max(...points.map((p) => p.y))) / 2
  const sign = (middle.x - cx) * nx + (middle.y - cy) * ny >= 0 ? 1 : -1
  const control = { x: middle.x + 2 * sign * nx * bulge, y: middle.y + 2 * sign * ny * bulge }
  const center = { x: (middle.x + control.x) / 2, y: (middle.y + control.y) / 2 }
  return {
    path: 'M' + a.x + ' ' + a.y + ' Q' + control.x + ' ' + control.y + ' ' + b.x + ' ' + b.y,
    center,
    bypass: true,
  }
}
