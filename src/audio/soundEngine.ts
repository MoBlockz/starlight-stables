/**
 * Cozy Web Audio Synthesizer for Starlight Stables.
 * Pure procedural Web Audio API: zero external audio assets to fail offline on iPad,
 * unlocked lazily on first touch/pointer gesture, pentatonic gentle chimes only.
 */

const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastBrushAt = 0;

  setEnabled(value: boolean) {
    this.enabled = value;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private ready(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    endFreq?: number,
  ) {
    const ctx = this.ready();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTap() {
    this.playTone(659.25, 0.09, 'triangle', 0.08, 0, 783.99);
  }

  playHoofbeat(stepIndex: number, isBoosted = false) {
    const ctx = this.ready();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const base = stepIndex % 2 === 0 ? 155 : 192;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBoosted ? base * 1.15 : base, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isBoosted ? 0.06 : 0.045, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playJump() {
    this.playTone(392, 0.16, 'sine', 0.12, 0, 659.25);
    this.playTone(587.33, 0.12, 'triangle', 0.07, 0.04, 880);
  }

  playDoubleJump() {
    this.playTone(659.25, 0.12, 'triangle', 0.1, 0, 987.77);
    this.playTone(880, 0.14, 'sine', 0.09, 0.05, 1318.51);
  }

  playCollect(streak = 0) {
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, streak % PENTATONIC_HZ.length));
    const freq = PENTATONIC_HZ[idx];
    this.playTone(freq, 0.18, 'sine', 0.11);
    this.playTone(freq * 1.5, 0.14, 'triangle', 0.05, 0.03);
  }

  playRainbowGallop() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this.playTone(f, 0.28, 'triangle', 0.09, i * 0.055);
    });
  }

  playSplash() {
    this.playTone(440, 0.11, 'sine', 0.07, 0, 740);
    this.playTone(620, 0.12, 'triangle', 0.06, 0.04, 980);
  }

  /** Playful, encouraging little hop-chime (never a harsh buzzer!) */
  playGentleBoing() {
    this.playTone(330, 0.14, 'sine', 0.09, 0, 440);
    this.playTone(440, 0.16, 'triangle', 0.07, 0.08, 523.25);
  }

  playSparkle() {
    this.playTone(880, 0.14, 'sine', 0.08);
    this.playTone(1174.66, 0.16, 'triangle', 0.07, 0.05);
    this.playTone(1567.98, 0.18, 'sine', 0.05, 0.1);
  }

  playBrush() {
    const now = performance.now();
    if (now - this.lastBrushAt < 120) return;
    this.lastBrushAt = now;
    const freq = 620 + Math.random() * 260;
    this.playTone(freq, 0.11, 'sine', 0.05, 0, freq * 1.18);
  }

  playCrunch() {
    this.playTone(260, 0.07, 'triangle', 0.1, 0, 180);
    this.playTone(310, 0.07, 'triangle', 0.09, 0.09, 210);
    this.playTone(659.25, 0.18, 'sine', 0.08, 0.18, 880);
  }

  playHappyNeigh() {
    // Cheerful melodic mini-whinny chime
    this.playTone(587.33, 0.12, 'triangle', 0.09, 0, 880);
    this.playTone(880, 0.11, 'sine', 0.08, 0.1, 783.99);
    this.playTone(783.99, 0.16, 'sine', 0.07, 0.2, 1046.5);
  }

  playFirework() {
    this.playTone(520, 0.14, 'sine', 0.07, 0, 960);
    this.playTone(1046.5, 0.22, 'triangle', 0.07, 0.08, 783.99);
    this.playTone(1318.51, 0.2, 'sine', 0.05, 0.12);
  }

  playFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.24, 'triangle', 0.11, i * 0.1);
      this.playTone(n * 1.5, 0.18, 'sine', 0.045, i * 0.1 + 0.02);
    });
    this.playTone(1046.5, 0.55, 'sine', 0.1, 0.42);
    this.playTone(1318.51, 0.55, 'triangle', 0.07, 0.44);
  }
}

export const soundEngine = new SoundEngine();
