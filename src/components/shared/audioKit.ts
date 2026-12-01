// ============================================
// TYPES
// ============================================

export interface BackgroundAudio {
  /**
   * Starts playback, resolves true once the audio context is running
   */
  start: () => Promise<boolean>;
  /**
   * Suspends the audio context
   */
  pause: () => void;
  /**
   * Resumes a suspended audio context
   */
  resume: () => void;
  /**
   * Master volume from 0 to 1
   */
  setVolume: (value: number) => void;
  /**
   * Whether the audio context is currently running
   */
  isRunning: () => boolean;
  /**
   * Fades out and releases all audio resources
   */
  destroy: () => void;
}

export interface AudioHostOptions {
  /**
   * Builds the sound graph once, connect everything to `out`
   * Return a cleanup function to stop timers
   */
  build: (ctx: AudioContext, out: GainNode) => (() => void) | void;
  /**
   * Fade-in time in seconds
   * @default 0.5
   */
  fadeIn?: number;
  /**
   * Master gain multiplier applied on top of the volume
   * @default 1
   */
  scale?: number;
}

export type NoiseKind = "white" | "pink" | "brown";

type ContextConstructor = typeof AudioContext;

// ============================================
// CONSTANTS
// ============================================

const FADE_OUT = 0.5;

// ============================================
// HELPERS
// ============================================

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const rand = (min: number, max: number) =>
  min + Math.random() * (max - min);

export const midiToHz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const getContextConstructor = (): ContextConstructor | null => {
  const w = window as unknown as {
    AudioContext?: ContextConstructor;
    webkitAudioContext?: ContextConstructor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
};

const fillNoise = (data: Float32Array, kind: NoiseKind) => {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let last = 0;

  for (let i = 0; i < data.length; i++) {
    const w = Math.random() * 2 - 1;

    if (kind === "white") {
      data[i] = w;
    } else if (kind === "pink") {
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      data[i] = last * 3.5;
    }
  }
};

export const createNoiseBuffer = (
  ctx: AudioContext,
  seconds: number,
  kind: NoiseKind,
) => {
  const buffer = ctx.createBuffer(
    2,
    Math.floor(ctx.sampleRate * seconds),
    ctx.sampleRate,
  );
  for (let channel = 0; channel < 2; channel++) {
    fillNoise(buffer.getChannelData(channel), kind);
  }
  return buffer;
};

export const createImpulse = (
  ctx: AudioContext,
  seconds: number,
  decay: number,
) => {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return buffer;
};

export const createLoop = (ctx: AudioContext, buffer: AudioBuffer) => {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start(0, Math.random() * buffer.duration);
  return source;
};

export const createFilter = (
  ctx: AudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.707,
) => {
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  return filter;
};

export const createLfo = (
  ctx: AudioContext,
  frequency: number,
  depth: number,
  target: AudioParam,
) => {
  const lfo = ctx.createOscillator();
  const amount = ctx.createGain();
  lfo.type = "sine";
  lfo.frequency.value = frequency;
  amount.gain.value = depth;
  lfo.connect(amount);
  amount.connect(target);
  lfo.start();
  return lfo;
};

// ============================================
// HOST
// ============================================

/**
 * Dara UI audio host - Shared lifecycle for the synthesized background sounds
 *
 * Features:
 * - Creates the audio context lazily on the first start
 * - Master gain with fade-in and fade-out and a safety compressor
 * - Pause, resume and volume control
 * - Hands the sound graph to a build function and cleans it up on destroy
 */
export const createAudioHost = ({
  build,
  fadeIn = 0.5,
  scale = 1,
}: AudioHostOptions): BackgroundAudio => {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let cleanup: (() => void) | null = null;
  let volume = 0.5;
  let destroyed = false;

  const applyVolume = (smooth: number) => {
    if (!ctx || !master) return;
    master.gain.setTargetAtTime(volume * scale, ctx.currentTime, smooth);
  };

  const start = async () => {
    if (destroyed) return false;

    if (!ctx) {
      const Constructor = getContextConstructor();
      if (!Constructor) return false;

      const created = new Constructor();
      const out = created.createGain();
      out.gain.value = 0;

      const compressor = created.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 24;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.3;
      out.connect(compressor);
      compressor.connect(created.destination);

      ctx = created;
      master = out;

      const result = build(created, out);
      cleanup = typeof result === "function" ? result : null;
      applyVolume(fadeIn / 3);
    }

    const c = ctx;
    if (c.state === "suspended") {
      try {
        await c.resume();
      } catch {
        return false;
      }
    }

    return c.state === "running";
  };

  const pause = () => {
    if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
  };

  const resume = () => {
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
  };

  const destroy = () => {
    destroyed = true;
    cleanup?.();
    cleanup = null;

    const c = ctx;
    const m = master;
    ctx = null;
    master = null;
    if (!c || !m) return;

    m.gain.cancelScheduledValues(c.currentTime);
    m.gain.setTargetAtTime(0, c.currentTime, FADE_OUT / 4);
    window.setTimeout(
      () => {
        void c.close().catch(() => {});
      },
      FADE_OUT * 1000 + 100,
    );
  };

  return {
    start,
    pause,
    resume,
    setVolume: (value) => {
      volume = clamp(value, 0, 1);
      applyVolume(0.08);
    },
    isRunning: () => ctx?.state === "running",
    destroy,
  };
};
