import { Group, type Bone } from "three";

import { finish } from "../court/model";

import { addFace } from "./face";
import { contour, oval } from "./shape";

function hair(parent: Bone): void {
  const dark = finish(0x152037, 0.87);
  const mid = finish(0x22304a, 0.8);
  const light = finish(0x304462, 0.77);
  oval(parent, dark, [0, 0.058, -0.035], [0.132, 0.13, 0.135]);
  oval(parent, dark, [0, -0.004, -0.096], [0.106, 0.097, 0.064]);
  contour(
    parent,
    finish(0x04aba9),
    [
      [0.034, 0.124, 0.139, -0.008],
      [0.038, 0.127, 0.142, -0.008],
      [0.07, 0.13, 0.14, -0.01],
      [0.073, 0.126, 0.138, -0.01],
    ],
  );
  // Each lock has a swept tip and a broader root buried in the crown.
  for (let i = 0; i < 13; i++) {
    const lock = new Group();
    lock.rotation.y = Math.PI * 2 * i / 13;
    parent.add(lock);
    const fall = i === 1 || i === 11 ? 0.027 : 0.045 + 0.02 * Math.sin(i * 3);
    const tip = i === 1 ? -0.057 : -0.038;
    contour(
      lock,
      i % 3 === 1 ? mid : dark,
      [
        [fall, 0, 0, 0.143, tip],
        [fall + 0.034, 0.025, 0.014, 0.137, tip * 0.53],
        [0.115, 0.052, 0.033, 0.103, 0.006],
        [0.154, 0.048, 0.037, 0.073, 0.016],
        [0.18, 0.012, 0.008, 0.044, 0.024],
        [0.181, 0, 0, 0.042, 0.025],
      ],
      12,
    );
  }
  for (const side of [-1, 1]) {
    contour(
      parent,
      dark,
      [
        [-0.03, 0, 0, 0.051, side * 0.103],
        [-0.014, 0.009, 0.013, 0.048, side * 0.105],
        [0.014, 0.015, 0.023, 0.042, side * 0.11],
        [0.053, 0.019, 0.041, 0.027, side * 0.106],
        [0.07, 0, 0, 0.02, side * 0.09],
      ],
    );
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.039;
    const h = 0.21 - Math.abs(i) * 0.012;
    contour(
      parent,
      i === 1 ? light : mid,
      [
        [0.1, 0, 0, -0.022, x],
        [0.135, 0.052, 0.088, -0.018, x],
        [0.169, 0.044, 0.071, 0.004, x + 0.01],
        [h - 0.012, 0.023, 0.033, -0.022, x + 0.038],
        [h, 0, 0, -0.052, x + 0.059],
      ],
      16,
    );
  }
}

function ears(parent: Bone): void {
  const skin = finish(0xffb38a, 0.9);
  const fold = finish(0xdf856a, 0.9);
  for (const side of [-1, 1]) {
    const ear = new Group();
    ear.position.set(side * 0.111, -0.024, -0.003);
    ear.rotation.set(Math.PI / 2, side * 0.89, 0, "YXZ");
    parent.add(ear);
    // Outer rim folds back into the recessed centre.
    contour(
      ear,
      skin,
      [
        [-0.012, 0, 0],
        [-0.008, 0.015, 0.026],
        [-0.002, 0.019, 0.035],
        [0.005, 0.019, 0.034, -0.002],
        [0.01, 0.016, 0.029, -0.004],
        [0.011, 0.013, 0.025, -0.004],
        [0.007, 0.01, 0.021, -0.004],
        [0.003, 0.006, 0.015],
        [0.002, 0, 0],
      ],
    );
    oval(ear, fold, [0, 0.0045, -0.005], [0.011, 0.002, 0.021]);
    oval(ear, skin, [-side * 0.006, 0.008, 0.004], [0.005, 0.0035, 0.008]);
  }
}

export function addHead(parent: Bone): void {
  addFace(parent);
  ears(parent);
  hair(parent);
}
