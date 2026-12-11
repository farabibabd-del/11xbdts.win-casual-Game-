// Synthesized Web Audio API casino, physics, and arcade sound engine

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = localStorage.getItem('world999_sound_muted') === '1';
      } catch {
        this.muted = false;
      }
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem('world999_sound_muted', val ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (endFreq && endFreq > 20) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  private noiseBurst(
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.5,
    gainVal = 0.08,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      if (endFreq) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      filter.Q.setValueAtTime(q, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch {
      // Ignore audio errors
    }
  }

  public playClick() {
    this.tone(780, 0.035, 'triangle', 0.045, 0, 420);
  }

  public playChip() {
    // Realistic clay poker chip clink
    this.noiseBurst(0.025, 3400, 'bandpass', 4.0, 0.07, 0);
    this.tone(2450, 0.04, 'sine', 0.045, 0, 2100);
    this.tone(3600, 0.03, 'triangle', 0.03, 0.012);
  }

  public playSpin() {
    this.noiseBurst(0.14, 900, 'bandpass', 1.4, 0.05, 0, 2200);
    this.tone(320, 0.07, 'triangle', 0.05, 0, 520);
    this.tone(520, 0.09, 'sine', 0.05, 0.06, 780);
  }

  public playCard() {
    this.playCardDeal();
  }

  public playCardDeal() {
    // Crisp linen card slide & snap onto felt
    this.noiseBurst(0.055, 1900, 'bandpass', 1.6, 0.09, 0, 900);
    this.tone(180, 0.035, 'sine', 0.035, 0.015, 95);
  }

  public playCardFlip() {
    this.noiseBurst(0.04, 2800, 'highpass', 1.2, 0.065, 0, 1400);
    this.tone(520, 0.045, 'triangle', 0.04, 0.008, 760);
  }

  public playDiceRoll() {
    const offsets = [0, 0.06, 0.13, 0.21, 0.3];
    offsets.forEach((delay, idx) => {
      const pitch = 1100 + ((idx * 370) % 700);
      this.noiseBurst(0.03, pitch, 'bandpass', 3.0, 0.08 - idx * 0.01, delay);
      this.tone(320 + idx * 45, 0.025, 'triangle', 0.04, delay, 180);
    });
  }

  public playRouletteTick(pitchScale = 1) {
    const f = 1400 * pitchScale;
    this.noiseBurst(0.016, f * 1.4, 'bandpass', 5.0, 0.055, 0);
    this.tone(f, 0.022, 'triangle', 0.035, 0, f * 0.65);
  }

  public playBallDrop() {
    this.playRouletteTick(1.15);
    this.playRouletteTick(0.95);
    this.tone(880, 0.06, 'sine', 0.05, 0.08, 620);
    this.tone(540, 0.08, 'triangle', 0.05, 0.15, 320);
  }

  public playReelTick() {
    this.noiseBurst(0.014, 1500, 'bandpass', 2.2, 0.035, 0);
  }

  public playReelStop(col = 0) {
    const base = 135 + col * 14;
    this.tone(base, 0.09, 'triangle', 0.09, 0, 62);
    this.noiseBurst(0.035, 1100, 'lowpass', 1.4, 0.06, 0);
  }

  public playCoinFlip() {
    this.tone(2400, 0.08, 'sine', 0.04, 0, 2900);
    this.tone(2850, 0.08, 'sine', 0.035, 0.09, 2400);
    this.tone(3200, 0.14, 'sine', 0.04, 0.18, 2700);
  }

  public playPlinkoPeg(row = 4) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const freq = scale[row % scale.length];
    this.tone(freq, 0.075, 'sine', 0.055, 0);
    this.tone(freq * 2, 0.04, 'triangle', 0.02, 0);
  }

  public playGemFind(step = 0) {
    const base = 660 * Math.pow(1.07, Math.min(12, step));
    this.tone(base, 0.11, 'sine', 0.065, 0);
    this.tone(base * 1.5, 0.14, 'triangle', 0.05, 0.04);
  }

  public playExplosion() {
    this.noiseBurst(0.45, 420, 'lowpass', 0.9, 0.18, 0, 75);
    this.tone(140, 0.35, 'sawtooth', 0.09, 0, 38);
    this.tone(90, 0.38, 'sine', 0.11, 0.02, 32);
  }

  public playTakeoff() {
    this.noiseBurst(0.28, 300, 'bandpass', 1.2, 0.07, 0, 1600);
    this.tone(180, 0.25, 'triangle', 0.05, 0, 420);
  }

  public playCashout() {
    this.tone(783.99, 0.1, 'triangle', 0.075, 0);
    this.tone(1046.5, 0.12, 'triangle', 0.08, 0.06);
    this.tone(1318.51, 0.22, 'sine', 0.09, 0.12);
    this.tone(2093, 0.24, 'sine', 0.045, 0.14);
  }

  public playBilliardsHit(intensity = 0.8) {
    const clamped = Math.max(0.2, Math.min(1, intensity));
    this.noiseBurst(0.022, 2600, 'bandpass', 4.5, 0.08 * clamped, 0);
    this.tone(1850, 0.032, 'sine', 0.055 * clamped, 0, 1100);
  }

  public playCarromStrike(intensity = 0.8) {
    const clamped = Math.max(0.2, Math.min(1, intensity));
    this.noiseBurst(0.03, 1400, 'bandpass', 2.8, 0.09 * clamped, 0);
    this.tone(440, 0.045, 'triangle', 0.065 * clamped, 0, 190);
  }

  public playSlice() {
    this.noiseBurst(0.09, 2800, 'highpass', 1.4, 0.09, 0, 750);
    this.tone(640, 0.065, 'sine', 0.04, 0, 220);
  }

  public playArrowHit() {
    this.tone(260, 0.07, 'triangle', 0.065, 0, 120);
    this.noiseBurst(0.04, 900, 'lowpass', 1.5, 0.08, 0.02);
  }

  public playChessMove() {
    this.tone(180, 0.055, 'sine', 0.08, 0, 85);
    this.noiseBurst(0.025, 750, 'lowpass', 1.8, 0.05, 0);
  }

  public playChessCapture() {
    this.playChessMove();
    this.tone(240, 0.065, 'triangle', 0.08, 0.035, 90);
    this.noiseBurst(0.03, 1200, 'bandpass', 2.0, 0.065, 0.035);
  }

  public playCountTick() {
    this.tone(1180, 0.018, 'sine', 0.025, 0);
  }

  public playLoss() {
    this.tone(210, 0.16, 'triangle', 0.06, 0, 140);
    this.tone(150, 0.22, 'sine', 0.06, 0.1, 95);
  }

  public playWin() {
    this.tone(523.25, 0.11, 'triangle', 0.075, 0);
    this.tone(659.25, 0.11, 'triangle', 0.075, 0.08);
    this.tone(783.99, 0.18, 'triangle', 0.09, 0.16);
    this.tone(1046.5, 0.25, 'sine', 0.06, 0.22);
  }

  public playBigWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      this.tone(n, 0.18, 'triangle', 0.08, i * 0.075);
      this.tone(n * 0.5, 0.18, 'sine', 0.05, i * 0.075);
    });
    this.tone(1567.98, 0.42, 'sine', 0.09, 0.38);
    this.noiseBurst(0.18, 4200, 'highpass', 1.2, 0.04, 0.36);
  }

  public playLaunch() {
    this.tone(440, 0.08, 'triangle', 0.045, 0);
    this.tone(554.37, 0.09, 'triangle', 0.05, 0.06);
    this.tone(659.25, 0.14, 'sine', 0.055, 0.12);
    this.tone(880, 0.22, 'sine', 0.04, 0.18);
  }

  public playPlayerJoin() {
    this.tone(587.33, 0.07, 'sine', 0.05, 0);
    this.tone(880, 0.12, 'triangle', 0.055, 0.065);
  }

  public playCrash() {
    this.playExplosion();
  }
}

export const gameSound = new GameSoundEngine();
