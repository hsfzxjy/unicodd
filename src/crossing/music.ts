// The score is a single loop, shared by every stop and both navigation dialogs.
import musicUrl from './watch.mp3'
let volume = 0
let score: HTMLAudioElement | undefined
let started = false

function sync() {
  if (!score) return
  if (!volume || document.hidden) {
    score.pause()
    return
  }
  if (score.paused) {
    void score.play().catch(() => {
      // Some browsers require a fresh gesture when a tab becomes visible.
      started = false
    })
  }
}

function start() {
  if (!volume || document.hidden) return
  started = true
  sync()
}

export function setMusicVolume(value: number) {
  volume = Math.min(1, Math.max(0, value))
  if (!score) {
    if (typeof Audio === 'undefined') return
    score = new Audio(musicUrl)
    score.preload = 'none'
    score.loop = true
    document.addEventListener('visibilitychange', () => {
      if (started) sync()
    })
    document.addEventListener('pointerup', start, { capture: true })
    document.addEventListener('keydown', start, { capture: true })
    document.addEventListener('click', start, { capture: true })
  }
  score.volume = volume
  if (!volume) sync()
  else if (started || navigator.userActivation?.hasBeenActive) start()
}
