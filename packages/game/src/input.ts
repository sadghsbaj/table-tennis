// Player-relative axes. Positive values mean right and forward on either side.
interface Axes {
  right: number;
  forward: number;
}

export interface TickInput {
  movement: Axes; // Direction with length at most one.
  turn?: number; // Signed stance steps on key down, positive to the right.
  paddle: Axes & { flip?: boolean }; // Mouse travel and a one-tick request to switch face.
  primary: {
    held: boolean;
    pressed: boolean;
    released: boolean;
  };
}
