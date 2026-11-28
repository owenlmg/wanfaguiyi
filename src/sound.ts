import { reactive } from 'vue'

type Tone = [offset: number, frequency: number, end: number, duration: number, gain: number, shape?: OscillatorType]
export type SettlementMode = 'full' | 'fast' | 'off'

type Cue =
  | 'start' | 'select' | 'release' | 'draw' | 'strike' | 'impact' | 'surge' | 'cataclysm'
  | 'boss' | 'rank-boss' | 'reward' | 'win' | 'loss' | 'flip' | 'common' | 'fine'
  | 'rare' | 'legend' | 'breakthrough' | 'ascension' | 'inspect' | 'resonance' | 'dao' | 'dao-ready'
  | 'ward' | 'kill'

const cues: Record<Cue, Tone[]> = {
  start: [[0, 293.66, 293.66, .26, .11], [.08, 440, 440, .32, .09], [.17, 587.33, 587.33, .44, .08]],
  select: [[0, 523.25, 523.25, .13, .12, 'triangle'], [.035, 783.99, 783.99, .16, .055]],
  inspect: [[0, 349.23, 523.25, .17, .055, 'triangle'], [.035, 659.25, 659.25, .18, .045]],
  resonance: [[0, 440, 440, .23, .10], [.027, 659.25, 659.25, .23, .09], [.06, 880, 880, .3, .07]],
  ward: [[0, 155, 78, .20, .20, 'triangle'], [.02, 110, 62, .22, .14, 'sawtooth']],
  kill: [[0, 196, 98, .24, .22, 'triangle'], [.05, 587.33, 587.33, .28, .12], [.13, 880, 880, .38, .11], [.22, 1174.66, 1174.66, .48, .09]],
  dao: [[0, 329.63, 493.88, .22, .14, 'triangle'], [.06, 659.25, 987.77, .28, .12], [.14, 1318.5, 1318.5, .36, .08]],
  'dao-ready': [[0, 523.25, 523.25, .18, .11, 'triangle'], [.07, 659.25, 659.25, .20, .11, 'triangle'], [.14, 783.99, 1046.5, .34, .12]],
  release: [[0, 392, 330, .1, .075, 'triangle']],
  draw: [[0, 310, 180, .09, .07, 'triangle'], [.045, 415, 260, .11, .065, 'triangle'], [.09, 587, 740, .14, .09]],
  strike: [[0, 180, 45, .23, .22, 'triangle'], [0, 680, 85, .14, .13, 'sawtooth'], [.035, 980, 350, .16, .07]],
  impact: [[0, 122, 47, .24, .24, 'triangle'], [.025, 523.25, 523.25, .28, .10], [.055, 783.99, 783.99, .34, .085]],
  surge: [[0, 142, 43, .36, .28, 'triangle'], [0, 587.33, 587.33, .36, .14], [.045, 739.99, 739.99, .42, .11], [.09, 880, 880, .5, .1], [.14, 1174.66, 1174.66, .52, .08]],
  cataclysm: [[0, 162, 37, .55, .27, 'triangle'], [0, 330, 92, .30, .15, 'sawtooth'], [.07, 523.25, 523.25, .55, .12], [.12, 783.99, 783.99, .62, .11], [.18, 1046.5, 1046.5, .7, .09]],
  'rank-boss': [[0, 130, 48, .33, .21, 'triangle'], [.09, 196, 196, .35, .12], [.2, 293.66, 277.18, .46, .14]],
  boss: [[0, 110, 34, .58, .25, 'triangle'], [.16, 146.83, 146.83, .55, .14], [.29, 196, 196, .68, .15], [.49, 293.66, 277.18, .71, .13]],
  reward: [[0, 440, 440, .23, .11], [.075, 587.33, 587.33, .33, .09], [.15, 739.99, 739.99, .35, .075]],
  win: [[0, 220, 220, 1.05, .25], [.16, 440, 440, .65, .16, 'triangle'], [.3, 523.25, 523.25, .65, .15], [.45, 659.25, 659.25, .78, .14], [.68, 880, 880, 1.05, .14], [.72, 1046.5, 1046.5, .95, .07]],
  flip: [[0, 210, 455, .12, .10, 'triangle']],
  common: [[0, 523.25, 523.25, .23, .12]],
  fine: [[0, 440, 440, .3, .14], [.08, 659.25, 659.25, .34, .1]],
  rare: [[0, 293.66, 293.66, .55, .16], [.09, 587.33, 587.33, .4, .13], [.19, 880, 880, .52, .1]],
  legend: [[0, 146.83, 73.42, .8, .22, 'triangle'], [.04, 587.33, 587.33, .62, .14], [.14, 739.99, 739.99, .61, .13], [.26, 987.77, 987.77, .7, .13], [.38, 1174.66, 1174.66, .8, .1]],
  breakthrough: [[0, 196, 196, .7, .15], [.14, 392, 392, .5, .14], [.28, 587.33, 587.33, .66, .12], [.45, 783.99, 783.99, .88, .10]],
  ascension: [[0, 130.81, 130.81, 1.5, .2], [.12, 261.63, 392, .8, .16, 'triangle'], [.36, 523.25, 523.25, .78, .13], [.62, 783.99, 783.99, .93, .12], [.92, 1046.5, 1046.5, 1.1, .13]],
  loss: [[.15, 293.66, 293.66, .25, .08], [.26, 196, 146.83, .4, .08]]
}

type Scene = 'quiet' | 'battle' | 'elite' | 'boss' | 'reward'
type Preferences = {
  music: boolean
  effects: boolean
  musicVolume: number
  effectsVolume: number
  fast: boolean
  settlementMode: SettlementMode
}
const defaults: Preferences = {
  music: true,
  effects: true,
  musicVolume: .34,
  effectsVolume: .58,
  fast: false,
  settlementMode: 'full'
}
const tracks: Record<Exclude<Scene, 'quiet'>, { notes: number[]; beat: number; bass: number; gain: number }> = {
  battle: { notes: [55, 60, 62, 64, 67, 64, 62, 60, 55, 60, 64, 69, 67, 64, 62, 60], beat: .52, bass: 43, gain: .11 },
  elite: { notes: [50, 57, 60, 62, 65, 62, 57, 60, 50, 53, 57, 65, 62, 60, 57, 53], beat: .37, bass: 38, gain: .14 },
  boss: { notes: [45, 52, 57, 52, 48, 55, 60, 55, 45, 52, 57, 60, 55, 53, 50, 48], beat: .32, bass: 33, gain: .15 },
  reward: { notes: [60, 64, 67, 72, 69, 67, 64, 62, 60, 64, 67, 76, 72, 69, 67, 64], beat: .63, bass: 48, gain: .10 }
}

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

function preferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem('wanfa-audio') ?? '{}')
    const fast = typeof saved.fast === 'boolean' ? saved.fast : defaults.fast
    const settlementMode: SettlementMode =
      saved.settlementMode === 'full' || saved.settlementMode === 'fast' || saved.settlementMode === 'off'
        ? saved.settlementMode
        : fast ? 'fast' : defaults.settlementMode
    return {
      music: typeof saved.music === 'boolean' ? saved.music : defaults.music,
      effects: typeof saved.effects === 'boolean' ? saved.effects : defaults.effects,
      fast,
      settlementMode,
      musicVolume: Number.isFinite(saved.musicVolume) ? Math.max(0, Math.min(1, saved.musicVolume)) : defaults.musicVolume,
      effectsVolume: Number.isFinite(saved.effectsVolume) ? Math.max(0, Math.min(1, saved.effectsVolume)) : defaults.effectsVolume
    }
  } catch {
    return { ...defaults }
  }
}

class AudioManager {
  readonly settings = reactive(preferences())
  private context?: AudioContext
  private effects?: GainNode
  private music?: GainNode
  private duck?: GainNode
  private stem?: GainNode
  private timer?: ReturnType<typeof setInterval>
  private scene: Scene = 'quiet'
  private hidden = false
  private visibilityBound = false
  private settlementNodes = new Set<OscillatorNode>()
  private lastTickAt = 0

  unlock = () => {
    if (typeof AudioContext === 'undefined') return
    this.bindVisibility()
    try {
      if (!this.context) {
        this.context = new AudioContext()
        this.effects = this.context.createGain()
        this.music = this.context.createGain()
        this.duck = this.context.createGain()
        this.effects.connect(this.context.destination)
        this.music.connect(this.duck).connect(this.context.destination)
        this.applySettings()
        this.startScene()
      }
      if (!this.hidden && this.context.state !== 'running') void this.context.resume().catch(() => {})
    } catch {
      // Audio permissions never affect gameplay.
    }
  }

  private bindVisibility() {
    if (this.visibilityBound || typeof document === 'undefined') return
    this.visibilityBound = true
    this.hidden = document.hidden
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden
      if (this.hidden) {
        this.stopStem()
        this.stopSettlementSounds()
        if (this.context && this.context.state === 'running') void this.context.suspend().catch(() => {})
      } else {
        if (this.context && this.context.state === 'suspended') void this.context.resume().catch(() => {})
        this.startScene()
      }
    })
  }

  configure(next: Partial<Preferences>) {
    const musicToggled = next.music !== undefined && next.music !== this.settings.music
    Object.assign(this.settings, next)
    this.applySettings()
    if (musicToggled) this.startScene()
    try { localStorage.setItem('wanfa-audio', JSON.stringify(this.settings)) } catch {}
  }

  setScene(scene: Scene) {
    if (this.scene === scene) return
    this.scene = scene
    this.startScene()
  }

  play(cue: Cue, trackAsSettlement = false) {
    if (cue === 'boss' || cue === 'rank-boss' || cue === 'win' || cue === 'breakthrough' || cue === 'ascension' || cue === 'dao') {
      this.duckMusic()
    }
    this.effect(cues[cue], trackAsSettlement)
  }

  reveal(quality: number) {
    this.play('flip')
    this.play((['common', 'fine', 'rare', 'legend'] as const)[quality] ?? 'common')
  }

  effect(tones: Tone[], trackAsSettlement = false) {
    if (this.hidden || !this.settings.effects || !this.context || !this.effects) return
    this.schedule(tones, this.effects, this.context.currentTime, trackAsSettlement)
  }

  // Throttled crisp settlement ticks; immediately cancellable on skip/close.
  playSettlementTick(kind: 'power' | 'mult' | 'resonance' | 'ward' | 'dao', step: number) {
    const now = performance.now()
    if (kind !== 'resonance' && kind !== 'ward' && kind !== 'dao' && now - this.lastTickAt < 52) return
    this.lastTickAt = now
    if (kind === 'resonance') {
      this.play('resonance', true)
      return
    }
    if (kind === 'ward') {
      this.play('ward', true)
      return
    }
    if (kind === 'dao') {
      this.play('dao', true)
      return
    }
    if (kind === 'mult') {
      // Progressively rising pitch for multiplier increases.
      const base = 523.25 * 2 ** (Math.min(10, step) * 2 / 12)
      this.effect([[0, base, base * 1.06, .13, .11, 'triangle'], [.02, base * 1.5, base * 1.5, .14, .045]], true)
      return
    }
    // Crisp short pentatonic pluck for power increments.
    const scale = [392, 440, 493.88, 587.33, 659.25, 783.99]
    const pitch = scale[step % scale.length]
    this.effect([[0, pitch, pitch, .085, .095, 'triangle']], true)
  }

  stopSettlementSounds() {
    for (const osc of this.settlementNodes) {
      try {
        osc.stop()
        osc.disconnect()
      } catch {}
    }
    this.settlementNodes.clear()
  }

  private applySettings() {
    if (!this.context || !this.effects || !this.music) return
    const now = this.context.currentTime
    this.effects.gain.setTargetAtTime(this.settings.effects ? this.settings.effectsVolume : 0, now, .05)
    this.music.gain.setTargetAtTime(this.settings.music ? this.settings.musicVolume : 0, now, .09)
  }

  private duckMusic() {
    if (!this.context || !this.duck || !this.settings.effects || this.settings.effectsVolume === 0) return
    const time = this.context.currentTime
    const gain = this.duck.gain
    gain.cancelScheduledValues(time)
    gain.setTargetAtTime(.23, time, .07)
    gain.setTargetAtTime(1, time + 1.45, .26)
  }

  private stopStem() {
    clearInterval(this.timer)
    this.timer = undefined
    const previous = this.stem
    this.stem = undefined
    if (previous && this.context) {
      const now = this.context.currentTime
      previous.gain.cancelScheduledValues(now)
      previous.gain.setTargetAtTime(0, now, .14)
      setTimeout(() => previous.disconnect(), 780)
    }
  }

  private startScene() {
    if (!this.context || !this.music) return
    this.stopStem()
    if (this.scene === 'quiet' || !this.settings.music || this.hidden) return
    const context = this.context
    const now = context.currentTime
    const track = tracks[this.scene]
    const stem = context.createGain()
    this.stem = stem
    stem.gain.setValueAtTime(0, now)
    stem.gain.setTargetAtTime(1, now, .18)
    stem.connect(this.music)
    let cursor = 0
    let next = now + .05
    const tick = () => {
      if (this.hidden || !this.settings.music) return
      if (next < context.currentTime) next = context.currentTime + .04
      while (next < context.currentTime + .33) {
        const note = frequency(track.notes[cursor % track.notes.length])
        const notes: Tone[] = [[0, note, note, track.beat * 1.52, track.gain, 'triangle'], [.018, note * 2, note * 2, .17, track.gain * .22]]
        if (cursor % 4 === 0) {
          const low = frequency(track.bass + (cursor % 8 === 0 ? 0 : 7))
          notes.push([0, low, low, track.beat * 3.6, track.gain * 1.48])
        }
        this.schedule(notes, stem, next, false)
        cursor++
        next += track.beat
      }
    }
    tick()
    this.timer = setInterval(tick, 160)
  }

  private schedule(tones: Tone[], output: GainNode, time: number, trackAsSettlement: boolean) {
    const context = this.context
    if (!context) return
    for (const [offset, pitch, end, duration, gain, shape = 'sine'] of tones) {
      const start = time + offset
      const oscillator = context.createOscillator()
      const envelope = context.createGain()
      oscillator.type = shape
      oscillator.frequency.setValueAtTime(pitch, start)
      oscillator.frequency.exponentialRampToValueAtTime(end, start + duration)
      envelope.gain.setValueAtTime(.001, start)
      envelope.gain.exponentialRampToValueAtTime(gain, start + .014)
      envelope.gain.exponentialRampToValueAtTime(.001, start + duration)
      oscillator.connect(envelope).connect(output)
      if (trackAsSettlement) this.settlementNodes.add(oscillator)
      oscillator.onended = () => {
        if (trackAsSettlement) this.settlementNodes.delete(oscillator)
        oscillator.disconnect()
        envelope.disconnect()
      }
      oscillator.start(start)
      oscillator.stop(start + duration)
    }
  }
}

export const audioManager = new AudioManager()
export const playSound = (cue: Cue) => audioManager.play(cue)
export const playScoreNote = (step: number) => audioManager.playSettlementTick('power', step)
export const playSettlementSound = (kind: 'power' | 'mult' | 'resonance' | 'ward' | 'dao', step: number) =>
  audioManager.playSettlementTick(kind, step)
export const stopSettlementSounds = () => audioManager.stopSettlementSounds()

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', audioManager.unlock, { passive: true })
  window.addEventListener('keydown', audioManager.unlock, { passive: true })
}
