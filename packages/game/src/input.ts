// Player-relative axes. Positive values mean right and forward on either side.
interface Axes {
  right: number;
  forward: number;
}

export interface TickInput {
  movement: Axes; // Direction with length at most one.
  paddle: Axes; // Relative mouse displacement after sensitivity, not velocity.
  primary: {
    held: boolean;
    pressed: boolean;
    released: boolean;
  };
}
