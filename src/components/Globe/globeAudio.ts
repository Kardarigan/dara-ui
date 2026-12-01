import {
  createAudioHost,
  createFilter,
  createImpulse,
  createLfo,
  createLoop,
  createNoiseBuffer,
  rand,
} from "../shared/audioKit";
import type { BackgroundAudio } from "../shared/audioKit";

// ============================================
// CONSTANTS
// ============================================

const PING_FREQS = [1174.66, 1396.91, 1760, 2349.32, 3135.96];
const TICK_MS = 1000;

/**
 * Dara UI Globe audio - Synthesized deep space void, no audio files
 *
 * Features:
 * - Sub drone with two slightly detuned sines that beat very slowly
 * - Dark pad whose filter drifts like a slow tide
 * - Thin cosmic wind that sweeps up and down
 * - Distant rumble from low-passed brown noise
 * - Rare soft pings that swell in and dissolve into a long empty reverb
 * - Slow fade-in so the silence feels like it opens
 */
export const createGlobeAudio = (): BackgroundAudio =>
  createAudioHost({
    fadeIn: 4,
    scale: 0.9,
    build: (ctx, out) => {
      const brown = createNoiseBuffer(ctx, 10, "brown");
      const pink = createNoiseBuffer(ctx, 8, "pink");

      // ----- Space -----
      const space = ctx.createConvolver();
      space.buffer = createImpulse(ctx, 5, 2.2);
      const spaceTone = createFilter(ctx, "lowpass", 2400);
      const spaceOut = ctx.createGain();
      spaceOut.gain.value = 0.7;
      const spaceIn = ctx.createGain();
      spaceIn.connect(space);
      space.connect(spaceTone);
      spaceTone.connect(spaceOut);
      spaceOut.connect(out);

      const tone = (
        type: OscillatorType,
        frequency: number,
        target: AudioNode,
      ) => {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = frequency;
        osc.connect(target);
        osc.start();
        return osc;
      };

      // ----- Sub drone -----
      const subGain = ctx.createGain();
      subGain.gain.value = 0.14;
      tone("sine", 41.2, subGain);
      tone("sine", 41.55, subGain);
      createLfo(ctx, 0.04, 0.05, subGain.gain);
      subGain.connect(out);

      // ----- Pad -----
      const padTone = createFilter(ctx, "lowpass", 380, 0.9);
      createLfo(ctx, 0.03, 240, padTone.frequency);
      const padGain = ctx.createGain();
      padGain.gain.value = 0.05;
      tone("triangle", 110, padTone);
      tone("triangle", 110.7, padTone);
      tone("sine", 164.8, padTone);
      tone("triangle", 82.4, padTone);
      padTone.connect(padGain);
      padGain.connect(out);
      padGain.connect(spaceIn);

      // ----- Wind -----
      const windTone = createFilter(ctx, "bandpass", 520, 3);
      createLfo(ctx, 0.05, 300, windTone.frequency);
      const windGain = ctx.createGain();
      windGain.gain.value = 0.035;
      createLfo(ctx, 0.07, 0.02, windGain.gain);
      createLoop(ctx, pink).connect(windTone);
      windTone.connect(windGain);
      windGain.connect(out);
      windGain.connect(spaceIn);

      // ----- Rumble -----
      const rumbleTone = createFilter(ctx, "lowpass", 90);
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.3;
      createLoop(ctx, brown).connect(rumbleTone);
      rumbleTone.connect(rumbleGain);
      rumbleGain.connect(out);

      // ============================================
      // PINGS
      // ============================================
      const ping = () => {
        const when = ctx.currentTime + 0.05;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const level = rand(0.012, 0.03);

        osc.type = "sine";
        osc.frequency.value =
          PING_FREQS[Math.floor(Math.random() * PING_FREQS.length)];

        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.linearRampToValueAtTime(level, when + 1.4);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 7);

        osc.connect(gain);
        gain.connect(out);
        gain.connect(spaceIn);
        osc.start(when);
        osc.stop(when + 7.2);
      };

      let nextPing = ctx.currentTime + 4;
      let timer = 0;

      const tick = () => {
        if (ctx.state === "running" && ctx.currentTime >= nextPing) {
          ping();
          nextPing = ctx.currentTime + rand(8, 18);
        }

        timer = window.setTimeout(tick, TICK_MS);
      };

      tick();

      return () => window.clearTimeout(timer);
    },
  });
