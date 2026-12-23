import { AnimationMixer, type AnimationAction, type AnimationClip, type Object3D } from "three";

export interface Playback {
  clip(index: number): void;
  play(playing: boolean): void;
  speed(rate: number): void;
  seek(seconds: number): void;
  advance(seconds: number): void;
  dispose(): void;
}

export function createPlayback(
  root: Object3D,
  clips: AnimationClip[],
  onPose: (seconds: number) => void,
): Playback {
  const mixer = new AnimationMixer(root);
  let action: AnimationAction | undefined;

  function update(seconds: number): void {
    if (!action)
      return;
    mixer.update(seconds);
    onPose(action.time);
  }

  return {
    clip(index: number) {
      mixer.stopAllAction();
      const clip = clips.at(index);
      action = clip ? mixer.clipAction(clip).play() : undefined;
      update(0);
    },
    play(playing: boolean) {
      if (action)
        action.paused = !playing;
    },
    speed(rate: number) {
      mixer.timeScale = rate;
    },
    seek(seconds: number) {
      if (!action)
        return;
      action.paused = true;
      // Sample the exact pose, including the final frame of a looping clip.
      action.time = Math.max(0, Math.min(seconds, action.getClip().duration));
      update(0);
    },
    advance(seconds: number) {
      if (action && !action.paused)
        update(seconds);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}
