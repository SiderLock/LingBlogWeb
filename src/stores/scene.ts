import { defineStore } from 'pinia';
import type { SceneMode, SceneState, SceneTransitionPhase } from '../types/models';

export const useSceneStore = defineStore('scene', {
  state: (): SceneState => ({
    mode: 'home',
    fromMode: null,
    toMode: null,
    targetRoute: null,
    transitionPhase: 'idle',
    generation: 0,
    documentVisible: true,
    reducedMotion: false,
  }),
  actions: {
    beginTransition(toMode: SceneMode, targetRoute: string): number {
      this.generation += 1;
      this.fromMode = this.mode;
      this.toMode = toMode;
      this.targetRoute = targetRoute;
      this.transitionPhase = 'exiting';
      return this.generation;
    },
    setTransitionPhase(phase: Exclude<SceneTransitionPhase, 'idle'>, generation: number): boolean {
      if (generation !== this.generation || this.transitionPhase === 'idle') {
        return false;
      }
      this.transitionPhase = phase;
      return true;
    },
    completeTransition(generation: number): boolean {
      if (generation !== this.generation || this.transitionPhase === 'idle') {
        return false;
      }
      this.mode = this.toMode ?? this.mode;
      this.fromMode = null;
      this.toMode = null;
      this.targetRoute = null;
      this.transitionPhase = 'idle';
      return true;
    },
    cancelTransition(generation: number): boolean {
      if (generation !== this.generation || this.transitionPhase === 'idle') {
        return false;
      }
      this.mode = this.fromMode ?? this.mode;
      this.fromMode = null;
      this.toMode = null;
      this.targetRoute = null;
      this.transitionPhase = 'idle';
      this.generation += 1;
      return true;
    },
    setDocumentVisible(documentVisible: boolean) {
      this.documentVisible = documentVisible;
    },
    setReducedMotion(reducedMotion: boolean) {
      this.reducedMotion = reducedMotion;
    },
  },
});
