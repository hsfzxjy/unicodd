import type { InjectionKey, Ref } from 'vue'

export type Preferences = {
  musicVolume: number
  soundVolume: number
  reduceMotion: boolean
}

export const motionPreference: InjectionKey<Ref<boolean>> = Symbol('reduce-motion')
const key = 'unicodd.crossing.settings'
const defaults: Preferences = { musicVolume: 20, soundVolume: 100, reduceMotion: false }

function volume(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value)))
    : fallback
}

export function loadPreferences(): Preferences {
  const settings = { ...defaults }
  try {
    // Preserve the previous mute choices when upgrading to independent volume sliders.
    if (localStorage.getItem('unicodd.crossing.music') === 'off') settings.musicVolume = 0
    if (localStorage.getItem('unicodd.crossing.sound') === 'off') settings.soundVolume = 0
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (saved && typeof saved === 'object') {
      settings.musicVolume = volume(saved.musicVolume, settings.musicVolume)
      settings.soundVolume = volume(saved.soundVolume, settings.soundVolume)
      if (typeof saved.reduceMotion === 'boolean') settings.reduceMotion = saved.reduceMotion
    }
  } catch {
    // Settings still work for the current session when storage is unavailable.
  }
  return settings
}

export function savePreferences(settings: Preferences) {
  try {
    localStorage.setItem(key, JSON.stringify(settings))
  } catch {
    // Settings still work for the current session when storage is unavailable.
  }
}
