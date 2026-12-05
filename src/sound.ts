import { reactive } from 'vue'
import { getAudioAssetUrl } from './data/v3-assets'
import type { V3AudioKey } from './data/v3-assets'

type Tone = [offset: number, frequency: number, end: number, duration: number, gain: number, shape?: OscillatorType]
export type SettlementMode = 'full' | 'fast' | 'off'

export type Cue =
  | 'tap' | 'start' | 'select' | 'release' | 'draw' | 'strike' | 'impact' | 'surge' | 'cataclysm'
  | 'boss' | 'rank-boss' | 'reward' | 'win' | 'loss' | 'flip' | 'common' | 'fine'
  | 'rare' | 'legend' | 'breakthrough' | 'ascension' | 'inspect' | 'resonance' | 'dao' | 'dao-ready'
  | 'ward' | 'kill' | 'corrupt' | 'reincarnate'

const V3_CUE_MAP: Record<Cue, V3AudioKey> = {
  tap: 'tap',
  start: 'deal',
  select: 'select',
  release: 'tap',
  inspect: 'tap',
  draw: 'deal',
  flip: 'turn',
  strike: 'sword',
  impact: 'hit',
  surge: 'hit',
  cataclysm: 'sword',
  boss: 'break',
  'rank-boss': 'break',
  reward: 'reward',
  win: 'victory',
  loss: 'defeat',
  common: 'level',
  fine: 'level',
  rare: 'level',
  legend: 'level',
  breakthrough: 'break',
  ascension: 'break',
  resonance: 'resonate',
  dao: 'resonate',
  'dao-ready': 'resonate',
  ward: 'corrupt',
  corrupt: 'corrupt',
  kill: 'hit',
  reincarnate: 'reincarnate',
}

// Fallback synthesized WebAudio cues when OGG Vorbis decoding is unavailable
const cues: Record<Cue, Tone[]> = {
  tap: [[0, 440, 380, .07, .07, 'triangle']],
  start: [[0, 293.66, 293.66, .26, .11], [.08, 440, 440, .32, .09], [.17, 587.33, 587.33, .44, .08]],
  select: [[0, 523.25, 523.25, .13, .12, 'triangle'], [.035, 783.99, 783.99, .16, .055]],
  inspect: [[0, 349.23, 523.25, .17, .055, 'triangle'], [.035, 659.25, 659.25, .18, .045]],
  resonance: [[0, 440, 440, .23, .10], [.027, 659.25, 659.25, .23, .09], [.06, 880, 880, .3, .07]],
  ward: [[0, 155, 78, .20, .20, 'triangle'], [.02, 110, 62, .22, .14, 'sawtooth']],
  corrupt: [[0, 155, 78, .22, .20, 'triangle'], [.02, 110, 62, .24, .14, 'sawtooth']],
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
  reincarnate: [[0, 220, 164.81, .55, .16, 'triangle'], [.16, 329.63, 293.66, .6, .13], [.34, 440, 523.25, .75, .11]],
  loss: [[.15, 293.66, 293.66, .25, .08], [.26, 196, 146.83, .4, .08]],
}

export type Scene = 'quiet' | 'hub' | 'battle' | 'elite' | 'boss' | 'reward'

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
  settlementMode: 'full',
}

const SCENE_BGM_KEY: Record<Exclude<Scene, 'quiet'>, V3AudioKey> = {
  hub: 'clouds',
  reward: 'clouds',
  battle: 'duel',
  elite: 'duel',
  boss: 'duel',
}

const tracks: Record<Exclude<Scene, 'quiet'>, { notes: number[]; beat: number; bass: number; gain: number }> = {
  hub: { notes: [60, 62, 64, 67, 69, 67, 64, 62, 60, 64, 67, 72, 69, 67, 64, 62], beat: .72, bass: 48, gain: .08 },
  battle: { notes: [55, 60, 62, 64, 67, 64, 62, 60, 55, 60, 64, 69, 67, 64, 62, 60], beat: .52, bass: 43, gain: .11 },
  elite: { notes: [50, 57, 60, 62, 65, 62, 57, 60, 50, 53, 57, 65, 62, 60, 57, 53], beat: .37, bass: 38, gain: .14 },
  boss: { notes: [45, 52, 57, 52, 48, 55, 60, 55, 45, 52, 57, 60, 55, 53, 50, 48], beat: .32, bass: 33, gain: .15 },
  reward: { notes: [60, 64, 67, 72, 69, 67, 64, 62, 60, 64, 67, 76, 72, 69, 67, 64], beat: .63, bass: 48, gain: .10 },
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
      effectsVolume: Number.isFinite(saved.effectsVolume) ? Math.max(0, Math.min(1, saved.effectsVolume)) : defaults.effectsVolume,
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
  private bgmSource?: AudioBufferSourceNode
  private activeBgmKey?: V3AudioKey
  private bgmToken = 0
  private timer?: ReturnType<typeof setInterval>
  private scene: Scene = 'quiet'
  private hidden = false
  private visibilityBound = false
  private settlementNodes = new Set<AudioScheduledSourceNode>()
  private bufferCache = new Map<V3AudioKey, AudioBuffer | null>()
  private pendingLoads = new Map<V3AudioKey, Promise<AudioBuffer | null>>()
  private lastCueAt = new Map<string, number>()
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

  private loadBuffer(key: V3AudioKey): Promise<AudioBuffer | null> {
    if (!this.context || typeof fetch !== 'function') return Promise.resolve(null)
    if (this.bufferCache.has(key)) return Promise.resolve(this.bufferCache.get(key) ?? null)
    const inflight = this.pendingLoads.get(key)
    if (inflight) return inflight

    const ctx = this.context
    const url = getAudioAssetUrl(key)
    const promise = fetch(url)
      .then(res => (res.ok ? res.arrayBuffer() : null))
      .then(buf => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
      .then(decoded => {
        this.bufferCache.set(key, decoded)
        this.pendingLoads.delete(key)
        return decoded
      })
      .catch(() => {
        this.bufferCache.set(key, null)
        this.pendingLoads.delete(key)
        return null
      })

    this.pendingLoads.set(key, promise)
    return promise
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
    const prevBgm = this.scene === 'quiet' ? undefined : SCENE_BGM_KEY[this.scene]
    const nextBgm = scene === 'quiet' ? undefined : SCENE_BGM_KEY[scene]
    this.scene = scene
    // Keep seamless looping when two scenes share the same V3 track (e.g. battle -> elite)
    if (prevBgm && prevBgm === nextBgm && this.activeBgmKey === nextBgm && this.bgmSource) {
      return
    }
    this.startScene()
  }

  play(cue: Cue, trackAsSettlement = false) {
    if (this.hidden || !this.settings.effects) return
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const v3Key = V3_CUE_MAP[cue]
    // Deduplicate identical audio key triggered within 80ms so one user action never double-plays
    const prevKeyMs = this.lastCueAt.get(v3Key) ?? -Infinity
    if (nowMs - prevKeyMs < 80) return
    this.lastCueAt.set(v3Key, nowMs)

    if (
      cue === 'boss' || cue === 'rank-boss' || cue === 'win' ||
      cue === 'breakthrough' || cue === 'ascension' || cue === 'dao' || cue === 'reincarnate'
    ) {
      this.duckMusic()
    }

    if (!this.context || !this.effects) return

    const cached = this.bufferCache.get(v3Key)
    if (cached) {
      this.playBuffer(cached, trackAsSettlement)
      return
    }
    if (cached === null) {
      this.effect(cues[cue], trackAsSettlement)
      return
    }

    // Lazy-load V3 OGG on first use; play decoded buffer when ready (no duplicate overlap)
    void this.loadBuffer(v3Key).then(buf => {
      if (this.hidden || !this.settings.effects || !this.context || !this.effects) return
      if (buf) {
        this.playBuffer(buf, trackAsSettlement)
      } else {
        this.effect(cues[cue], trackAsSettlement)
      }
    })
  }

  private playBuffer(buffer: AudioBuffer, trackAsSettlement: boolean) {
    if (!this.context || !this.effects) return
    try {
      const source = this.context.createBufferSource()
      source.buffer = buffer
      source.connect(this.effects)
      if (trackAsSettlement) this.settlementNodes.add(source)
      source.onended = () => {
        if (trackAsSettlement) this.settlementNodes.delete(source)
        try { source.disconnect() } catch {}
      }
      source.start()
    } catch {
      // Ignore audio playback errors
    }
  }

  reveal(quality: number) {
    this.play((['common', 'fine', 'rare', 'legend'] as const)[quality] ?? 'common')
  }

  effect(tones: Tone[], trackAsSettlement = false) {
    if (this.hidden || !this.settings.effects || !this.context || !this.effects) return
    this.schedule(tones, this.effects, this.context.currentTime, trackAsSettlement)
  }

  playSettlementTick(kind: 'power' | 'mult' | 'resonance' | 'ward' | 'dao', step: number, intensityTier: 1 | 2 | 3 = 1) {
    if (this.hidden || !this.settings.effects) return
    if (!this.context) this.unlock()
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (kind !== 'resonance' && kind !== 'ward' && kind !== 'dao' && now - this.lastTickAt < 55) return
    this.lastTickAt = now
    // Decouple count vs intensity: Tier 1 stays restrained & crisp; Tier 2/3 climbs pitch & adds harmonic bass!
    const effectiveLift = intensityTier === 1 ? Math.min(2, Math.max(0, step)) : Math.min(11, Math.max(0, step + (intensityTier - 1) * 2))
    if (kind === 'resonance') {
      const root = 523.25 * 2 ** (Math.min(6, Math.floor(effectiveLift / 2)) / 12)
      const tones: Tone[] = [
        [0, root, root, 0.24, 0.14, 'triangle'],
        [0.035, root * 1.25, root * 1.25, 0.26, 0.12, 'triangle'],
        [0.075, root * 1.5, root * 1.5, 0.34, 0.12, 'sine'],
        [0.12, root * 2.0, root * 2.0, 0.36, 0.08, 'sine'],
      ]
      if (intensityTier >= 3) {
        tones.push([0, root * 0.5, root * 0.5, 0.38, 0.11, 'sine'])
      }
      this.effect(tones, true)
      return
    }
    if (kind === 'ward') {
      this.play('corrupt', true)
      return
    }
    if (kind === 'dao') {
      this.play('dao', true)
      return
    }
    if (kind === 'mult') {
      const base = 523.25 * 2 ** (effectiveLift * 1.35 / 12)
      const tones: Tone[] = [
        [0, base, base * 1.06, 0.15, 0.13, 'triangle'],
        [0.024, base * 1.5, base * 1.5, 0.18, 0.075, 'sine'],
      ]
      if (intensityTier >= 2) {
        tones.push([0.045, base * 2.0, base * 2.0, 0.18, 0.055, 'sine'])
      }
      if (intensityTier >= 3) {
        tones.push([0, base * 0.5, base * 0.48, 0.28, 0.11, 'sine'])
      }
      this.effect(tones, true)
      return
    }
    // Crisp pentatonic chime; Tier 1 stays steady & crisp, Tier 2/3 climbs with warm low body!
    const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66]
    const pitch = scale[Math.min(scale.length - 1, effectiveLift)]
    const tones: Tone[] = [
      [0, pitch, pitch * 1.02, 0.11, 0.12, 'triangle'],
      [0.018, pitch * 2, pitch * 2, 0.10, intensityTier >= 2 ? 0.06 : 0.035, 'sine'],
    ]
    if (intensityTier >= 3) {
      tones.push([0, pitch * 0.5, pitch * 0.49, 0.24, 0.10, 'sine'])
    }
    this.effect(tones, true)
  }

  playLethalBreak() {
    if (this.hidden || !this.settings.effects) return
    if (!this.context) this.unlock()
    // Crystalline jade crack + rising chime for 破敌!
    this.effect(
      [
        [0, 880, 1318.5, 0.12, 0.15, 'triangle'],
        [0.03, 1174.66, 1760, 0.22, 0.13, 'sine'],
        [0.06, 220, 146.83, 0.24, 0.13, 'sine'],
      ],
      true,
    )
  }

  playBurstImpact(tier: 1 | 2 | 3, isKill: boolean, isDaoArt = false) {
    if (this.hidden || !this.settings.effects) return
    if (!this.context) this.unlock()
    if (isDaoArt) {
      this.play('cataclysm', true)
    } else if (isKill) {
      this.play('kill', true)
    } else if (tier >= 3) {
      this.play('surge', true)
    } else {
      this.play('impact', true)
    }
    if (tier >= 3 || isKill) {
      // Deep resonant Xianxia bass thud saved strictly for high-burst / lethal final impact
      this.effect(
        [
          [0, 130.81, 65.41, 0.34, 0.18, 'sine'],
          [0.015, 196.0, 98.0, 0.28, 0.12, 'triangle'],
        ],
        true,
      )
    }
  }

  stopSettlementSounds() {
    for (const node of this.settlementNodes) {
      try {
        node.stop()
        node.disconnect()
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
    gain.setTargetAtTime(.28, time, .07)
    gain.setTargetAtTime(1, time + 1.2, .26)
  }

  private stopStem() {
    this.bgmToken++
    clearInterval(this.timer)
    this.timer = undefined
    this.activeBgmKey = undefined

    const prevSource = this.bgmSource
    this.bgmSource = undefined
    const previous = this.stem
    this.stem = undefined

    if (previous && this.context) {
      const now = this.context.currentTime
      previous.gain.cancelScheduledValues(now)
      previous.gain.setTargetAtTime(0, now, .14)
      setTimeout(() => {
        try { prevSource?.stop() } catch {}
        try { prevSource?.disconnect() } catch {}
        try { previous.disconnect() } catch {}
      }, 650)
    } else if (prevSource) {
      try { prevSource.stop() } catch {}
      try { prevSource.disconnect() } catch {}
    }
  }

  private startScene() {
    if (!this.context || !this.music) return
    this.stopStem()
    if (this.scene === 'quiet' || !this.settings.music || this.hidden) return

    const scene = this.scene
    const bgmKey = SCENE_BGM_KEY[scene]
    const token = this.bgmToken

    void this.loadBuffer(bgmKey).then(buf => {
      if (token !== this.bgmToken || this.hidden || !this.settings.music || !this.context || !this.music) return
      if (buf) {
        const now = this.context.currentTime
        const stem = this.context.createGain()
        stem.gain.setValueAtTime(0.001, now)
        stem.gain.setTargetAtTime(1, now, .22)
        stem.connect(this.music)

        const source = this.context.createBufferSource()
        source.buffer = buf
        source.loop = true
        source.connect(stem)
        source.start(now)

        this.stem = stem
        this.bgmSource = source
        this.activeBgmKey = bgmKey
      } else {
        this.startSynthScene(scene)
      }
    })
  }

  private startSynthScene(scene: Exclude<Scene, 'quiet'>) {
    if (!this.context || !this.music || !this.settings.music || this.hidden) return
    const context = this.context
    const now = context.currentTime
    const track = tracks[scene]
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
