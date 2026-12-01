import { createAudioHost, createFilter, midiToHz } from "../shared/audioKit";
import type { BackgroundAudio } from "../shared/audioKit";

// ============================================
// CONSTANTS
// ============================================

const BPM = 150;
const BEAT = 60 / BPM;
const LOOKAHEAD = 0.4;
const TICK_MS = 80;
const LEAD_PEAK = 0.11;
const BASS_PEAK = 0.2;

// ============================================
// SCORE
// ============================================

const MELODY: [number, number][][] = [
  [
    [76, 1],
    [71, 0.5],
    [72, 0.5],
    [74, 1],
    [72, 0.5],
    [71, 0.5],
  ],
  [
    [69, 1],
    [69, 0.5],
    [72, 0.5],
    [76, 1],
    [74, 0.5],
    [72, 0.5],
  ],
  [
    [71, 1.5],
    [72, 0.5],
    [74, 1],
    [76, 1],
  ],
  [
    [72, 1],
    [69, 1],
    [69, 2],
  ],
  [
    [74, 1.5],
    [77, 0.5],
    [81, 1],
    [79, 0.5],
    [77, 0.5],
  ],
  [
    [76, 1.5],
    [72, 0.5],
    [76, 1],
    [74, 0.5],
    [72, 0.5],
  ],
  [
    [71, 1.5],
    [72, 0.5],
    [74, 1],
    [76, 1],
  ],
  [
    [72, 1],
    [69, 1],
    [69, 2],
  ],
];

const BASS: number[][] = [
  [45, 52, 45, 52],
  [45, 52, 45, 52],
  [40, 47, 40, 47],
  [45, 52, 45, 52],
  [50, 57, 50, 57],
  [48, 55, 48, 55],
  [40, 47, 40, 47],
  [45, 52, 45, 52],
];

const ORDER = [0, 1, 2, 3, 0, 1, 2, 3, 4, 5, 6, 7];

/**
 * Dara UI Tetris audio - Synthesized retro chiptune loop, no audio files
 *
 * Features:
 * - Square wave lead and triangle bass scheduled ahead of time on the audio clock
 * - Eight-bar folk melody looped in a repeating A A B B form
 * - Short plucked envelopes for the classic console feel
 * - Keeps its place when the tab pauses and resumes
 */
export const createTetrisAudio = (): BackgroundAudio =>
  createAudioHost({
    fadeIn: 0.3,
    scale: 0.8,
    build: (ctx, out) => {
      const leadBus = createFilter(ctx, "lowpass", 3600);
      leadBus.connect(out);

      const bassBus = createFilter(ctx, "lowpass", 700);
      bassBus.connect(out);

      let step = 0;
      let barTime = ctx.currentTime + 0.1;
      let timer = 0;

      const voice = (
        type: OscillatorType,
        frequency: number,
        when: number,
        length: number,
        peak: number,
        bus: AudioNode,
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const hold = length * 0.88;

        osc.type = type;
        osc.frequency.value = frequency;

        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.linearRampToValueAtTime(peak, when + 0.006);
        gain.gain.linearRampToValueAtTime(peak * 0.7, when + hold * 0.7);
        gain.gain.linearRampToValueAtTime(0.0001, when + hold);

        osc.connect(gain);
        gain.connect(bus);
        osc.start(when);
        osc.stop(when + hold + 0.02);
      };

      const tick = () => {
        if (ctx.state === "running") {
          if (barTime < ctx.currentTime - 0.2) barTime = ctx.currentTime + 0.05;

          while (barTime < ctx.currentTime + LOOKAHEAD) {
            const bar = ORDER[step % ORDER.length];
            let at = barTime;

            MELODY[bar].forEach(([midi, beats]) => {
              voice(
                "square",
                midiToHz(midi),
                at,
                beats * BEAT,
                LEAD_PEAK,
                leadBus,
              );
              at += beats * BEAT;
            });

            BASS[bar].forEach((midi, index) => {
              voice(
                "triangle",
                midiToHz(midi),
                barTime + index * BEAT,
                BEAT,
                BASS_PEAK,
                bassBus,
              );
            });

            barTime += 4 * BEAT;
            step += 1;
          }
        }

        timer = window.setTimeout(tick, TICK_MS);
      };

      tick();

      return () => window.clearTimeout(timer);
    },
  });
