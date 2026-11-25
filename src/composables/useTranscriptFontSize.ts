import { ref } from 'vue'

const storageKey = 'unicodd.transcript-font-size'
export const minimumTranscriptFontSize = 12
export const maximumTranscriptFontSize = 24

export function useTranscriptFontSize() {
  const fontSize = ref<number>()
  try {
    const saved = Number(localStorage.getItem(storageKey))
    if (
      Number.isInteger(saved) &&
      saved >= minimumTranscriptFontSize &&
      saved <= maximumTranscriptFontSize
    )
      fontSize.value = saved
  } catch {
    // The responsive default still applies when storage is blocked.
  }

  function setFontSize(size: number) {
    const next = Math.max(minimumTranscriptFontSize, Math.min(maximumTranscriptFontSize, size))
    if (next === fontSize.value) return
    fontSize.value = next
    try {
      localStorage.setItem(storageKey, String(next))
    } catch {
      // The adjustment still applies to the open app.
    }
  }

  return { fontSize, setFontSize }
}
