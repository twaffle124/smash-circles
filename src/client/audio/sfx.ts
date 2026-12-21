import type { GameEvent } from '../../game-core/types';

/**
 * Web Audio API 기반 초경량 효과음 합성기.
 * 별도 오디오 파일 없이 타격/홈런/점프/상자/폭발/KO 사운드를 즉시 재생합니다.
 */
class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  playEvents(events: GameEvent[]): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    for (const ev of events) {
      switch (ev.kind) {
        case 'jump':
          this.tone(240, 440, 0.09, 'triangle', 0.09);
          break;
        case 'punch':
          this.tone(180, 75, 0.08, 'square', 0.07);
          break;
        case 'bat_hit':
          this.tone(480, 120, 0.14, 'sawtooth', 0.14);
          this.noise(0.1, 0.12);
          break;
        case 'slingshot_fire':
          this.tone(360, 620, 0.06, 'sine', 0.06);
          break;
        case 'slingshot_hit':
          this.tone(280, 120, 0.07, 'triangle', 0.09);
          break;
        case 'crate_break':
          this.noise(0.11, 0.1);
          this.tone(220, 140, 0.1, 'square', 0.07);
          break;
        case 'banana_slip':
          this.tone(520, 180, 0.2, 'sine', 0.11);
          break;
        case 'bomb_throw':
          this.tone(220, 320, 0.08, 'triangle', 0.07);
          break;
        case 'bomb_explode':
          this.noise(0.28, 0.2);
          this.tone(110, 32, 0.28, 'sawtooth', 0.18);
          break;
        case 'mushroom_use':
          this.tone(260, 580, 0.2, 'triangle', 0.11);
          break;
        case 'ko':
          this.tone(320, 75, 0.34, 'sawtooth', 0.15);
          this.noise(0.22, 0.14);
          break;
        default:
          break;
      }
    }
  }

  private tone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  private noise(duration: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }
}

export const sfx = new SoundEffects();
