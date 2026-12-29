import { describe, expect, it } from 'vitest'
import { guideCone, harbourLight } from '../src/crossing/light'

describe('harbour light over the voyage', () => {
  it('opens under a moon and stars and reaches sunrise only at Daybreak', () => {
    const night = harbourLight(0, false)
    const last = harbourLight(1, false)
    const day = harbourLight(0, true)
    expect(night.stars).toBe(1)
    expect(night.moonOpacity).toBe(1)
    expect(night.sunOpacity).toBe(0)
    expect(last.sunY).toBeGreaterThan(day.sunY)
    expect(last.sunOpacity).toBeLessThan(1)
    expect(day.moonOpacity).toBe(0)
    expect(day.stars).toBe(0)
    expect(day.sunOpacity).toBe(1)
    expect(day.lamplight).toBe(0)
  })

  it('continuously moves the moon west and down while the sky brightens', () => {
    const samples = Array.from({ length: 101 }, (_, i) => harbourLight(i / 100, false))
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1]
      const b = samples[i]
      expect(b.moonX).toBeLessThanOrEqual(a.moonX)
      expect(b.moonY).toBeGreaterThanOrEqual(a.moonY)
      expect(b.stars).toBeLessThanOrEqual(a.stars)
      expect(b.twilight).toBeGreaterThanOrEqual(a.twilight)
      expect(b.dawn).toBeGreaterThanOrEqual(a.dawn)
      expect(b.ambient).toBeGreaterThanOrEqual(a.ambient)
      expect(b.sunY).toBeLessThanOrEqual(a.sunY)
    }
  })

  it('clamps progress and reconstructs a stop deterministically', () => {
    expect(harbourLight(-1, false)).toEqual(harbourLight(0, false))
    expect(harbourLight(2, false)).toEqual(harbourLight(1, false))
    expect(harbourLight(0.45, false)).toEqual(harbourLight(0.45, false))
  })
})

describe('guiding beam geometry', () => {
  it('keeps the illuminated cone perpendicular to its axis at shallow and steep angles', () => {
    for (const target of [
      [80, 230],
      [850, 235],
      [1100, 240],
    ] as [number, number][]) {
      const origin: [number, number] = [1062, 80]
      const [a, b, c, d] = guideCone(origin, target)
      const dx = target[0] - origin[0],
        dy = target[1] - origin[1]
      const vx = d[0] - c[0],
        vy = d[1] - c[1]
      expect(Math.abs(dx * vx + dy * vy)).toBeLessThan(1e-7)
      expect((a[0] + b[0]) / 2).toBeCloseTo(origin[0])
      expect((a[1] + b[1]) / 2).toBeCloseTo(origin[1])
      expect((c[0] + d[0]) / 2).toBeCloseTo(target[0])
      expect((c[1] + d[1]) / 2).toBeCloseTo(target[1])
      expect(Math.hypot(vx, vy)).toBeGreaterThanOrEqual(45.99)
    }
  })
})
