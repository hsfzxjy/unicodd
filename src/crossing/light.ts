// Time belongs to the depicted stop, not to a wall clock or the time spent solving it.
// The last board reaches the rim of sunrise; Daybreak is a separate, fully risen sun.
export function harbourLight(progress: number, ending: boolean) {
  const clamp = (n: number) => Math.max(0, Math.min(1, n))
  const ease = (a: number, b: number, n: number) => {
    const t = clamp((n - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
  const t = ending ? 1 : clamp(progress) * 0.9
  const moonSet = ease(0, 0.78, t)
  const sunrise = ease(0.82, 1, t)
  const morning = ease(0.45, 1, t)
  const moonOpacity = 1 - ease(0.55, 0.8, t)
  const sunOpacity = ease(0.76, 0.94, t)
  return {
    twilight: ease(0.15, 0.66, t),
    dawn: ease(0.62, 1, t),
    stars: 1 - ease(0.27, 0.83, t),
    clouds: 0.18 + morning * 0.16,
    moonX: 38 - moonSet * 26,
    moonY: 27 + moonSet * 54,
    moonOpacity,
    sunX: 46 - sunrise * 4,
    sunY: 82 - sunrise * 38,
    sunOpacity,
    ambient: 0.56 + morning * 0.44,
    vesselLight: 0.74 + morning * 0.26,
    lamplight: 1 - ease(0.79, 1, t),
    birds: ease(0.56, 0.95, t),
    moonReflection: moonOpacity * 0.48,
    sunReflection: ease(0.62, 1, t),
  }
}

type Point = [number, number]

// The light opens across the ray, not horizontally on the water. A horizontal
// base collapses visually when the beam travels a long way at a shallow angle.
export function guideCone(origin: Point, target: Point, spread = 1): Point[] {
  const dx = target[0] - origin[0]
  const dy = target[1] - origin[1]
  const length = Math.hypot(dx, dy)
  const nx = length > 0 ? -dy / length : 0
  const ny = length > 0 ? dx / length : 1
  const radius = Math.min(65, Math.max(23, length * 0.095)) * spread
  const aperture = 2.3 * spread
  return [
    [origin[0] + nx * aperture, origin[1] + ny * aperture],
    [origin[0] - nx * aperture, origin[1] - ny * aperture],
    [target[0] - nx * radius, target[1] - ny * radius],
    [target[0] + nx * radius, target[1] + ny * radius],
  ]
}
