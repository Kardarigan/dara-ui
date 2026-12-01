import { useEffect, useRef } from "react";
import type { BackgroundAudio } from "./audioKit";

/**
 * useBackgroundAudio - Runs a synthesized sound engine for a background layer
 *
 * Features:
 * - Creates the engine when enabled and fades it out when disabled or unmounted
 * - Starts after the first user interaction when the browser blocks autoplay
 * - Pauses while the tab is hidden
 * - Keeps the volume in sync without restarting the engine
 */
export function useBackgroundAudio<T extends BackgroundAudio>(
  create: () => T,
  enabled: boolean,
  volume: number,
) {
  const audioRef = useRef<T | null>(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => {
    if (!enabled) return;

    const audio = create();
    audio.setVolume(volumeRef.current);
    audioRef.current = audio;

    const gestures = ["pointerdown", "keydown", "touchstart"] as const;
    const unlock = () => {
      void audio.start().then((running) => {
        if (!running) return;
        gestures.forEach((name) => window.removeEventListener(name, unlock));
      });
    };

    if (navigator.userActivation?.hasBeenActive) unlock();
    gestures.forEach((name) =>
      window.addEventListener(name, unlock, { passive: true }),
    );

    const onVisibility = () => {
      if (document.hidden) audio.pause();
      else audio.resume();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      audioRef.current = null;
      gestures.forEach((name) => window.removeEventListener(name, unlock));
      document.removeEventListener("visibilitychange", onVisibility);
      audio.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    audioRef.current?.setVolume(volume);
  }, [volume, enabled]);

  return audioRef;
}

export default useBackgroundAudio;
