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

// A ray and its surface footprint are placed in the same coordinate system.
// Stretch the normalized light texture along the ray, then flatten its end
// into an ellipse following the water's perspective.
export function guideRay(origin: Point, target: Point) {
  const dx = target[0] - origin[0]
  const dy = target[1] - origin[1]
  const length = Math.hypot(dx, dy)
  const width = Math.min(150, Math.max(55, length * 0.18))
  return {
    length,
    angle: Math.atan2(dy, dx),
    width,
    spotWidth: width * 0.85,
    spotHeight: Math.min(26, Math.max(12, width * 0.17)),
  }
}

function fade(from: number, to: number, n: number) {
  const t = Math.max(0, Math.min(1, (n - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// A soft approximation to light scattered by air. At a given distance each
// cross-section is Gaussian, with a weaker, wider haze. The ray tapers near
// the lantern and fades only at its water intersection. There is no polygon
// edge, including at the limits of the texture.
export function beamRadiance(distance: number, lateral: number) {
  if (distance <= 0 || distance >= 1 || Math.abs(lateral) >= 1) return 0
  const sigma = 0.037 + 0.3 * distance
  const core = Math.exp(-0.5 * (lateral / sigma) ** 2)
  const haze = Math.exp(-0.5 * (lateral / (sigma * 1.85)) ** 2)
  const along = fade(0, 0.025, distance) * (1 - fade(0.94, 1, distance))
  const edge = 1 - fade(0.78, 1, Math.abs(lateral))
  return (0.27 * core + 0.06 * haze) * (1 - 0.38 * distance) * along * edge
}
