type Cue = 'lift' | 'drop' | 'press' | 'split' | 'lit' | 'sail'

// Raise the whole effects mix without changing cue balance or music volume.
// The saved 0–100% preference is still a relative, linear gain control.
const effectsGain = 1.6
let volume = 1
let context: AudioContext | undefined
let output: GainNode | undefined
let grain: AudioBuffer | undefined

export function setSoundVolume(value: number): void {
  volume = Math.min(1, Math.max(0, value))
  if (output && context)
    output.gain.setTargetAtTime(volume * effectsGain, context.currentTime, 0.008)
}

// Each cue has a short attack and an independent decay. Disconnect voices as they finish.
function play(ctx: AudioContext, bus: GainNode, cue: Cue) {
  const start = ctx.currentTime
  function voice(
    source: AudioScheduledSourceNode,
    at: number,
    attack: number,
    decay: number,
    level: number,
  ) {
    const envelope = ctx.createGain()
    envelope.gain.setValueAtTime(0, at)
    envelope.gain.linearRampToValueAtTime(level, at + attack)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
    envelope.connect(bus)
    source.start(at)
    source.stop(at + attack + decay)
    source.onended = () => {
      source.disconnect()
      envelope.disconnect()
    }
    return envelope
  }

  function ring(frequency: number, level: number, decay: number, delay = 0, attack = 0.003) {
    const oscillator = ctx.createOscillator()
    oscillator.frequency.value = frequency
    oscillator.connect(voice(oscillator, start + delay, attack, decay, level))
  }

  function knock(frequency: number, level: number, duration: number, delay = 0) {
    if (!grain) {
      grain = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.12), ctx.sampleRate)
      const samples = grain.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    const source = ctx.createBufferSource()
    source.buffer = grain
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = 1.4
    source.connect(filter)
    filter.connect(voice(source, start + delay, 0.002, duration, level))
  }

  switch (cue) {
    case 'lift':
      knock(760, 0.24, 0.06)
      ring(388, 0.09, 0.07)
      ring(820, 0.035, 0.04)
      break
    case 'drop':
      knock(1450, 0.22, 0.045)
      ring(810, 0.075, 0.09)
      ring(2120, 0.033, 0.14)
      ring(3155, 0.015, 0.07)
      break
    case 'press':
      knock(480, 0.35, 0.1)
      ring(157, 0.16, 0.18)
      ring(282, 0.075, 0.12)
      knock(950, 0.12, 0.06, 0.05)
      break
    case 'split':
      knock(700, 0.23, 0.06)
      ring(315, 0.13, 0.09)
      for (const delay of [0.045, 0.09, 0.125]) {
        knock(2100, 0.15, 0.04, delay)
        ring(1200 + delay * 1600, 0.04, 0.08, delay)
      }
      break
    case 'lit':
      // Inharmonic partials of a single bell strike.
      ring(512, 0.075, 1.7)
      ring(778, 0.035, 1.35)
      ring(1326, 0.02, 0.84)
      ring(2112, 0.01, 0.52)
      break
    case 'sail':
      ring(136, 0.09, 1.2, 0, 0.14)
      ring(273, 0.026, 1.05, 0, 0.15)
      ring(407, 0.016, 0.92, 0, 0.16)
      break
  }
}

export function sound(cue: Cue): void {
  if (!volume || typeof AudioContext === 'undefined') return
  try {
    if (!context) {
      context = new AudioContext()
      output = context.createGain()
      output.gain.value = volume * effectsGain
      // Catch loud coincident cues while leaving individual quiet sounds untouched.
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -4
      limiter.knee.value = 0
      limiter.ratio.value = 20
      limiter.attack.value = 0.003
      limiter.release.value = 0.08
      output.connect(limiter)
      limiter.connect(context.destination)
    }
    if (!output) return
    if (context.state === 'suspended') void context.resume().catch(() => {})
    play(context, output, cue)
  } catch {
    // Audio availability varies by browser and device. Keep the board playable.
  }
}
