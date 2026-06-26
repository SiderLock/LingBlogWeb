import { ref, onMounted } from 'vue';
import { Howl } from 'howler';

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

export function useSound() {
  onMounted(() => {
    const saved = localStorage.getItem('sound-muted');
    isMuted.value = saved === 'true';
  });

  function preloadSounds() {
    Object.entries(SOUNDS).forEach(([key, config]) => {
      soundCache[key] = new Howl({
        src: [config.src],
        volume: config.volume,
        preload: true,
      });
    });
  }

  function play(soundName: string) {
    if (isMuted.value) return;
    const sound = soundCache[soundName];
    if (sound) {
      sound.play();
    }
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
