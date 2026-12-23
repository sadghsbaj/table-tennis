import { AnimationClip, NumberKeyframeTrack, Object3D } from "three";
import { expect, test, vi } from "vitest";

import { createPlayback } from "./playback";

const reach = new AnimationClip(
  "Reach",
  2,
  [new NumberKeyframeTrack(".position[x]", [0, 2], [0, 2])],
);

test("scrubbing samples the pose immediately and resumes in slow motion", () => {
  const root = new Object3D();
  const onPose = vi.fn();
  const player = createPlayback(root, [reach], onPose);
  player.clip(0);
  player.speed(0.25);
  player.seek(1);
  expect(root.position.x).toBe(1);
  player.advance(0.5);
  expect(onPose).toHaveBeenLastCalledWith(1);
  player.play(true);
  player.advance(0.5);
  expect(root.position.x).toBe(1.125);
  player.play(false);
  player.advance(0.5);
  expect(root.position.x).toBe(1.125);
  player.dispose();
});

test("the last frame stays visible until playback loops", () => {
  const root = new Object3D();
  const player = createPlayback(root, [reach], vi.fn());
  player.clip(0);
  player.seek(2);
  expect(root.position.x).toBe(2);
  player.play(true);
  player.advance(0.25);
  expect(root.position.x).toBe(0.25);
  player.dispose();
});

test("changing clips clears the previous pose and retains the speed", () => {
  const root = new Object3D();
  const lift = new AnimationClip(
    "Lift",
    1,
    [new NumberKeyframeTrack(".position[y]", [0, 1], [1, 2])],
  );
  const player = createPlayback(root, [reach, lift], vi.fn());
  player.clip(0);
  player.speed(0.5);
  player.seek(1);
  player.clip(1);
  expect(root.position.toArray()).toEqual([0, 1, 0]);
  player.advance(1);
  expect(root.position.y).toBe(1.5);
  player.dispose();
  expect(root.position.y).toBe(0);
});
