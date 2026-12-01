import {
  clamp,
  createAudioHost,
  createFilter,
  createLfo,
  createLoop,
  createNoiseBuffer,
  rand,
} from "../shared/audioKit";
import type { BackgroundAudio } from "../shared/audioKit";

export interface MatrixAudio extends BackgroundAudio {
  /**
   * Stream density from 0 to 1
   */
  setIntensity: (value: number) => void;
  /**
   * How close and bright the sound is from 0 to 1
   */
  setPresence: (value: number) => void;
}

// ============================================
// CONSTANTS
// ============================================

const TICK_MS = 60;
const SCALE = [0, 3, 5, 7, 10];
const DEGREES = 15;

// ============================================
// HELPERS
// ============================================

const degreeFreq = (degree: number) =>
  220 *
  Math.pow(
    2,
    (SCALE[degree % SCALE.length] +
      12 * (2 + Math.floor(degree / SCALE.length))) /
      12,
  );

/**
 * Dara UI Matrix audio - Synthesized digital hum and data chirps, no audio files
 *
 * Features:
 * - Low detuned drone that slowly breathes
 * - Filtered static bed that follows the stream density
 * - Random data blips from a minor pentatonic set with a soft echo
 * - Fast blip runs that sound like data being decoded
 * - Presence control that moves the sound from distant and soft to close and crisp
 */
export const createMatrixAudio = (): MatrixAudio => {
  let intensity = 0.5;
  let presence = 0.5;
  let apply: (() => void) | null = null;

  const host = createAudioHost({
    fadeIn: 1.5,
    build: (ctx, out) => {
      const pink = createNoiseBuffer(ctx, 5, "pink");

      // ----- Drone -----
      const droneTone = createFilter(ctx, "lowpass", 240, 0.7);
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0;

      const voices: [OscillatorType, number, number][] = [
        ["sawtooth", 55, 0.35],
        ["sawtooth", 55.4, 0.35],
        ["sine", 110.1, 0.3],
      ];
      voices.forEach(([type, frequency, level]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = frequency;
        gain.gain.value = level;
        osc.connect(gain);
        gain.connect(droneTone);
        osc.start();
      });
      droneTone.connect(droneGain);
      droneGain.connect(out);
      createLfo(ctx, 0.09, 0.02, droneGain.gain);

      // ----- Static -----
      const bedTone = createFilter(ctx, "bandpass", 2600, 0.5);
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0;
      createLoop(ctx, pink).connect(bedTone);
      bedTone.connect(bedGain);
      bedGain.connect(out);

      // ----- Blips -----
      const blips = ctx.createGain();
      blips.connect(out);

      const echoDelay = ctx.createDelay(1);
      echoDelay.delayTime.value = 0.23;
      const echoTone = createFilter(ctx, "lowpass", 2800);
      const echoFeedback = ctx.createGain();
      echoFeedback.gain.value = 0.38;
      const echoSend = ctx.createGain();
      echoSend.gain.value = 0.4;
      blips.connect(echoSend);
      echoSend.connect(echoDelay);
      echoDelay.connect(echoTone);
      echoTone.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoTone.connect(out);

      // ============================================
      // LEVELS
      // ============================================
      apply = () => {
        const t = ctx.currentTime;
        const near = 0.3 + 0.7 * presence;

        droneGain.gain.setTargetAtTime(0.09 + 0.07 * presence, t, 0.4);
        bedGain.gain.setTargetAtTime((0.01 + 0.05 * intensity) * near, t, 0.4);
      };
      apply();

      // ============================================
      // BLIPS
      // ============================================
      const blip = (when: number, frequency: number, decay: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const level =
          rand(0.025, 0.07) *
          (0.35 + 0.65 * intensity) *
          (0.4 + 0.6 * presence);

        osc.type = Math.random() < 0.55 ? "square" : "sine";
        osc.frequency.value = frequency;

        gain.gain.setValueAtTime(0, when);
        gain.gain.linearRampToValueAtTime(level, when + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.002 + decay);

        osc.connect(gain);

        if (typeof ctx.createStereoPanner === "function") {
          const pan = ctx.createStereoPanner();
          pan.pan.value = Math.random() * 2 - 1;
          gain.connect(pan);
          pan.connect(blips);
        } else {
          gain.connect(blips);
        }

        osc.start(when);
        osc.stop(when + decay + 0.05);
      };

      const burst = (when: number) => {
        const length = 4 + Math.floor(Math.random() * 5);
        const direction = Math.random() < 0.5 ? -1 : 1;
        const start = Math.floor(Math.random() * 10);

        for (let i = 0; i < length; i++) {
          blip(
            when + i * 0.045,
            degreeFreq(clamp(start + direction * i, 0, DEGREES - 1)),
            rand(0.02, 0.05),
          );
        }
      };

      let timer = 0;

      const tick = () => {
        if (ctx.state === "running") {
          const seconds = TICK_MS / 1000;
          const rate = (1.5 + 16 * intensity) * (0.5 + 0.5 * presence);
          const expected = rate * seconds;
          let count = Math.floor(expected);
          if (Math.random() < expected - count) count++;

          for (let i = 0; i < count; i++) {
            blip(
              ctx.currentTime + Math.random() * seconds,
              degreeFreq(Math.floor(Math.random() * DEGREES)),
              rand(0.02, 0.07),
            );
          }

          if (Math.random() < seconds * (0.1 + 0.5 * intensity)) {
            burst(ctx.currentTime + Math.random() * seconds);
          }
        }

        timer = window.setTimeout(tick, TICK_MS);
      };

      tick();

      return () => {
        window.clearTimeout(timer);
        apply = null;
      };
    },
  });

  return {
    ...host,
    setIntensity: (value) => {
      intensity = clamp(value, 0, 1);
      apply?.();
    },
    setPresence: (value) => {
      presence = clamp(value, 0, 1);
      apply?.();
    },
  };
};
