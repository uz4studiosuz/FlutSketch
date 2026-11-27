"use client";

// Telefon uchun sezgi: qisqa tebranish va "tiq" ovozlari.
// Ovozlar fayl emas — Web Audio bilan sintez qilinadi (yengil, tarmoqsiz).

export type HapticKind = "pick" | "drop" | "snap" | "tap" | "cancel";

const SOUND_KEY = "fs.ui.sound";
let audio: AudioContext | null = null;

export function isSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {}
}

const VIBRATE: Record<HapticKind, number | number[]> = {
  pick: 14,
  drop: [10, 40, 18],
  snap: 8,
  tap: 6,
  cancel: [24, 50, 24],
};

/** [chastota Gts, davomiylik s, balandlik] — bir nechta qisqa tovush ketma-ket. */
const TONES: Record<HapticKind, [number, number, number][]> = {
  pick: [[1250, 0.035, 0.12]],
  drop: [
    [900, 0.03, 0.12],
    [1500, 0.05, 0.1],
  ],
  snap: [[1800, 0.025, 0.09]],
  tap: [[1400, 0.02, 0.06]],
  cancel: [
    [520, 0.05, 0.1],
    [380, 0.06, 0.08],
  ],
};

function play(kind: HapticKind) {
  if (!isSoundOn()) return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === "suspended") void audio.resume();
    let t = audio.currentTime;
    for (const [freq, dur, vol] of TONES[kind]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);
      t += dur * 0.8;
    }
  } catch {
    // Ovoz ixtiyoriy.
  }
}

/** Tebranish (qo'llab-quvvatlansa) va "tiq" ovozi. */
export function haptic(kind: HapticKind) {
  try {
    navigator.vibrate?.(VIBRATE[kind]);
  } catch {}
  play(kind);
}
