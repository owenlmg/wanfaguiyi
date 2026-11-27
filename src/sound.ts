type Tone = [offset: number, frequency: number, end: number, duration: number, gain: number, shape?: OscillatorType]
type Cue = 'start' | 'select' | 'release' | 'draw' | 'strike' | 'impact' | 'surge' | 'cataclysm' | 'boss' | 'reward' | 'win' | 'loss'

const cues: Record<Cue, Tone[]> = {
  start: [[0, 293.66, 293.66, .26, .11], [.08, 440, 440, .32, .09], [.17, 587.33, 587.33, .44, .08]],
  select: [[0, 523.25, 523.25, .13, .12, 'triangle'], [.035, 783.99, 783.99, .16, .055]],
  release: [[0, 392, 330, .1, .075, 'triangle']],
  draw: [[0, 310, 180, .09, .07, 'triangle'], [.045, 415, 260, .11, .065, 'triangle'], [.09, 587, 740, .14, .09]],
  strike: [[0, 180, 45, .23, .22, 'triangle'], [0, 680, 85, .14, .13, 'sawtooth'], [.035, 980, 350, .16, .07]],
  impact: [[0, 122, 47, .24, .24, 'triangle'], [.025, 523.25, 523.25, .28, .10], [.055, 783.99, 783.99, .34, .085]],
  surge: [[0, 142, 43, .36, .28, 'triangle'], [0, 587.33, 587.33, .36, .14], [.045, 739.99, 739.99, .42, .11], [.09, 880, 880, .5, .1], [.14, 1174.66, 1174.66, .52, .08]],
  cataclysm: [[0, 162, 37, .55, .27, 'triangle'], [0, 330, 92, .30, .15, 'sawtooth'], [.07, 523.25, 523.25, .55, .12], [.12, 783.99, 783.99, .62, .11], [.18, 1046.5, 1046.5, .7, .09]],
  boss: [[0, 146.83, 146.83, .45, .16, 'triangle'], [.08, 220, 220, .4, .12], [.2, 293.66, 277.18, .42, .08]],
  reward: [[0, 440, 440, .23, .11], [.075, 587.33, 587.33, .33, .09], [.15, 739.99, 739.99, .35, .075]],
  win: [[.18, 392, 392, .32, .085], [.26, 587.33, 587.33, .29, .085], [.34, 783.99, 783.99, .43, .07]],
  loss: [[.15, 293.66, 293.66, .25, .08], [.26, 196, 146.83, .4, .08]]
}

let context: AudioContext | undefined
let output: GainNode | undefined
let muted = false

export function setMuted(value: boolean) {
  muted = value
  if (output && context) output.gain.setTargetAtTime(value ? 0 : .43, context.currentTime, .02)
}

const scale = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66]

export function playScoreNote(index: number) {
  const pitch = scale[Math.min(index, scale.length - 1)]
  playTones([[0, pitch, pitch, .125, .12, 'triangle'], [.015, pitch * 2, pitch * 2, .095, .036]])
}
export function playSound(cue: Cue) {
  playTones(cues[cue])
}
function playTones(tones: Tone[]) {
  if (muted || typeof AudioContext === 'undefined') return
  try {
    if (!context) {
      context = new AudioContext()
      output = context.createGain()
      output.gain.value = .43
      output.connect(context.destination)
    }
    if (context.state === 'suspended') void context.resume().catch(() => {})
    const time = context.currentTime
    for (const [offset, frequency, end, duration, gain, shape = 'sine'] of tones) {
      const start = time + offset
      const oscillator = context.createOscillator()
      const envelope = context.createGain()
      oscillator.type = shape
      oscillator.frequency.setValueAtTime(frequency, start)
      oscillator.frequency.exponentialRampToValueAtTime(end, start + duration)
      envelope.gain.setValueAtTime(.001, start)
      envelope.gain.exponentialRampToValueAtTime(gain, start + .014)
      envelope.gain.exponentialRampToValueAtTime(.001, start + duration)
      oscillator.connect(envelope)
      envelope.connect(output!)
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
      oscillator.start(start)
      oscillator.stop(start + duration)
    }
  } catch {
    // Audio availability never changes game state.
  }
}
