import { ref, onMounted } from 'vue';
import type { Howl } from 'howler';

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
  onMounted(() => {
    const saved = localStorage.getItem('sound-muted');
    isMuted.value = saved === 'true';
  });

  function preloadSounds(soundNames = Object.keys(SOUNDS)) {
    soundNames.forEach((soundName) => { void ensureSound(soundName); });
  }

  async function play(soundName: string) {
    if (isMuted.value) return;
    const sound = await ensureSound(soundName);
    if (sound && !isMuted.value) sound.play();
  }

  function toggleMute() {
    isMuted.value = !isMuted.value;
    localStorage.setItem('sound-muted', String(isMuted.value));
  }

  return {
    isMuted,
    preloadSounds,
    play,
    toggleMute,
  };
}
