/**
 * 用 Web Audio 现合成音效，不加载外部音频。
 * AudioContext 只在开始、重新开始或恢复游戏的用户手势里创建。
 */
export class AudioBus {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private engineOsc: OscillatorNode | null = null
  private engineGain: GainNode | null = null
  private engineFilter: BiquadFilterNode | null = null

  unlock(): void {
    try {
      const AudioCtx = window.AudioContext
      if (!this.ctx) {
        this.ctx = new AudioCtx()
        this.master = this.ctx.createGain()
        this.master.gain.value = 0.85
        this.master.connect(this.ctx.destination)
        this.noiseBuffer = this.createNoise(this.ctx)
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
    } catch {
      this.ctx = null
      this.master = null
    }
  }

  startEngine(): void {
    this.unlock()
    if (!this.ctx || !this.master || this.engineOsc) return
    const osc = this.ctx.createOscillator()
    const filter = this.ctx.createBiquadFilter()
    const gain = this.ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.value = 62
    filter.type = 'lowpass'
    filter.frequency.value = 220
    gain.gain.value = 0.0001
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    osc.start()
    this.engineOsc = osc
    this.engineFilter = filter
    this.engineGain = gain
  }

  /** 引擎音高跟随航速。audible 为 false 时只压低音量，方便暂停。 */
  setEngine(speed: number, audible: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain || !this.engineFilter) return
    const now = this.ctx.currentTime
    this.engineOsc.frequency.setTargetAtTime(58 + speed * 1.2, now, 0.12)
    this.engineFilter.frequency.setTargetAtTime(180 + speed * 4, now, 0.12)
    this.engineGain.gain.setTargetAtTime(audible ? 0.018 : 0.0001, now, 0.08)
  }

  stopEngine(): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return
    const now = this.ctx.currentTime
    this.engineGain.gain.cancelScheduledValues(now)
    this.engineGain.gain.setTargetAtTime(0.0001, now, 0.05)
    this.engineOsc.stop(now + 0.12)
    this.engineOsc = null
    this.engineGain = null
    this.engineFilter = null
  }

  playCollect(): void {
    this.tone(720, 0.07, 'square', 0.04)
    this.tone(1180, 0.12, 'square', 0.035, undefined, 0.06)
  }

  playHit(): void {
    this.noise(0.2, 0.11, 700)
    this.tone(150, 0.24, 'sine', 0.07, 48)
  }

  playDash(): void {
    this.tone(190, 0.24, 'sawtooth', 0.045, 980)
  }

  playStart(): void {
    this.tone(420, 0.08, 'square', 0.03)
    this.tone(640, 0.12, 'square', 0.028, undefined, 0.07)
  }

  playGameOver(): void {
    this.noise(0.45, 0.08, 420)
    this.tone(392, 0.2, 'sawtooth', 0.05, 196)
    this.tone(262, 0.28, 'triangle', 0.045, 90, 0.18)
    this.tone(140, 0.45, 'sine', 0.05, 50, 0.36)
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    toFreq?: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.master) return
    const start = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(1, freq), start)
    if (toFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, toFreq), start + duration)
    }
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }

  private noise(duration: number, volume: number, filterFreq: number): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return
    const start = this.ctx.currentTime
    const source = this.ctx.createBufferSource()
    source.buffer = this.noiseBuffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = filterFreq
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    source.start(start)
    source.stop(start + duration)
  }

  private createNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.45)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
    return buffer
  }
}
