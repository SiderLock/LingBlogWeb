import { ref, onMounted, onUnmounted } from 'vue';
import type { Howl } from 'howler';
import { useMotionLifecycle } from './useMotionLifecycle';

const isMuted = ref(false);

interface SoundConfig {
  src: string;
  volume: number;
}

const SOUNDS: Record<string, SoundConfig> = {
  warp: { src: '/sounds/warp.mp3', volume: 0.3 },
  trackSwitch: { src: '/sounds/track-switch.mp3', volume: 0.15 },
  hover: { src: '/sounds/hover.mp3', volume: 0.1 },
  startup: { src: '/sounds/startup.mp3', volume: 0.2 },
};

const soundCache: Record<string, Howl> = {};
const soundPromises: Record<string, Promise<Howl | null>> = {};

async function ensureSound(soundName: string): Promise<Howl | null> {
  const config = SOUNDS[soundName];
  if (!config) return null;
  if (soundCache[soundName]) return soundCache[soundName];

  soundPromises[soundName] ??= fetch(config.src, { method: 'HEAD' }).then(async (response) => {
    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || !contentType.startsWith('audio/')) return null;

    const { Howl } = await import('howler');
    const sound = new Howl({
      src: [config.src],
      volume: config.volume,
      preload: true,
    });
    soundCache[soundName] = sound;
    return sound;
  }).catch(() => null);

  return soundPromises[soundName];
}

export function useSound() {
  const lifecycle = useMotionLifecycle();
  lifecycle.start();
  let playGeneration = 0;

  onMounted(() => {
    try {
      const saved = localStorage.getItem('sound-muted');
      isMuted.value = saved === 'true';
    } catch {
      // Storage access can be blocked in private browsing; sound stays enabled.
    }
  });

  function preloadSounds(soundNames = Object.keys(SOUNDS)) {
    if (!lifecycle.documentVisible.value) return;
    soundNames.forEach((soundName) => { void ensureSound(soundName); });
  }

  async function play(soundName: string) {
    if (isMuted.value || !lifecycle.documentVisible.value) return;
    const generation = playGeneration;
    const sound = await ensureSound(soundName);
    if (
      sound
      && generation === playGeneration
      && lifecycle.documentVisible.value
      && !isMuted.value
    ) sound.play();
  }

  function toggleMute() {
    isMuted.value = !isMuted.value;
    try {
      localStorage.setItem('sound-muted', String(isMuted.value));
    } catch {
      // Muting still applies for this session when storage is unavailable.
    }
  }

  lifecycle.registerCleanup(() => { playGeneration += 1; });
  onUnmounted(() => {
    playGeneration += 1;
    lifecycle.stop();
  });

  return {
    isMuted,
    preloadSounds,
    play,
    toggleMute,
  };
}
