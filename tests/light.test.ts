import { describe, expect, it } from 'vitest'
import { beamRadiance, guideRay, harbourLight } from '../src/crossing/light'
import { chapters, stages, storyProgress } from '../src/crossing/stages'

describe('harbour light over the voyage', () => {
  it('anchors optional crossings to their latest story prerequisite', () => {
    const stop = (name: string, n: number) =>
      stages.indexOf(chapters.find((chapter) => chapter.name === name)!.stops[n - 1])
    const narrows = storyProgress(stop('Narrows', 1), false)
    const registry = storyProgress(stop('Registry', 1), false)
    expect(narrows).toBe(storyProgress(stop('Bunting', 2), true))
    expect(registry).toBe(storyProgress(stop('Fleet', 3), true))
    expect(narrows).toBeCloseTo(0.415, 3)
    expect(registry).toBeCloseTo(0.878, 3)
    expect(storyProgress(stop('Narrows', 3), true)).toBeCloseTo(narrows + 0.06)
    expect(storyProgress(stop('Registry', 3), true)).toBeCloseTo(registry + 0.06)
    expect(harbourLight(narrows, false).moonOpacity).toBeGreaterThan(0.8)
    expect(harbourLight(registry, false).moonOpacity).toBeLessThan(0.02)
    expect(harbourLight(registry, false).dawn).toBeGreaterThan(harbourLight(narrows, false).dawn)
    expect(harbourLight(storyProgress(stop('Registry', 3), true), false).sunOpacity).toBeLessThan(1)
    expect(storyProgress(-1, false)).toBe(0)
    expect(storyProgress(stages.length, false)).toBe(1)
  })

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

describe('guiding beam geometry and scattered light', () => {
  it('ends the ray at its water footprint at shallow and steep angles', () => {
    const origin: [number, number] = [1062, 80]
    for (const target of [
      [80, 230],
      [850, 235],
      [1100, 240],
    ] as [number, number][]) {
      const ray = guideRay(origin, target)
      expect(origin[0] + ray.length * Math.cos(ray.angle)).toBeCloseTo(target[0])
      expect(origin[1] + ray.length * Math.sin(ray.angle)).toBeCloseTo(target[1])
    }
  })

  it('projects horizontal cross-sections onto the water', () => {
    const origin: [number, number] = [1300, 85]
    const target: [number, number] = [320, 290]
    const ray = guideRay(origin, target)
    expect(origin[0] + ray.height * Math.tan(ray.shear)).toBeCloseTo(target[0])
    expect(origin[1] + ray.height).toBeCloseTo(target[1])
    // The air texture has no pixels beyond its horizontal surface slice.
    expect(beamRadiance(1.01, 0)).toBe(0)
  })

  it('fades smoothly across the air rather than clipping a triangle', () => {
    expect(beamRadiance(0, 0)).toBe(0)
    expect(beamRadiance(1, 0)).toBe(0)
    expect(beamRadiance(0.6, 1)).toBe(0)
    expect(beamRadiance(0.6, 0)).toBeGreaterThan(beamRadiance(0.6, 0.3))
    expect(beamRadiance(0.6, 0.3)).toBeGreaterThan(beamRadiance(0.6, 0.8))
    expect(beamRadiance(0.6, 0.2)).toBeCloseTo(beamRadiance(0.6, -0.2))
    expect(beamRadiance(0.95, 0)).toBeGreaterThan(0)
    expect(beamRadiance(0.95, 0)).toBeLessThan(beamRadiance(0.88, 0) * 0.5)
    expect(beamRadiance(0.98, 0)).toBeLessThan(beamRadiance(0.88, 0) * 0.15)
    expect(beamRadiance(0.995, 0)).toBeLessThan(0.002)
  })
})
