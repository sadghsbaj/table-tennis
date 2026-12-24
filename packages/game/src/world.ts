// Metres, seconds and kilograms. Origin on the floor below the net midpoint.
// +X is home player's right, +Y is up, +Z points towards the home end.
export const TABLE = Object.freeze({
  width: 1.525,
  length: 2.74,
  height: 0.76,
  thickness: 0.032,
  netHeight: 0.1525,
  netOverhang: 0.1525,
  postRadius: 0.014,
});

export const BALL = Object.freeze({ radius: 0.02, mass: 0.0027 });
export const BLADE = Object.freeze({
  radius: 0.078,
  stretch: 1.07,
  thickness: 0.0065,
  rubberRadius: 0.077,
  rubberThickness: 0.004,
});
export const SIMULATION_HZ = 120;

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}
