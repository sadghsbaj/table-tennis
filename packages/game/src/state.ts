import { localLineup, type MatchFormat } from "./lineup";
import { BALL, TABLE, type Vector3 } from "./world";

export interface PlayerState {
  controller: "player" | "bot";
  position: Vector3;
  velocity: Vector3;
  stance: number; // Selected body turn, from -1 (left) to +1 (right).
  yaw: number; // Radians about world Y, zero looks towards the away end.
}

export interface BallState {
  position: Vector3;
  velocity: Vector3;
  angularVelocity: Vector3; // Right-hand rule about world axes, radians per second.
}

export function cloneBall(ball: BallState): BallState {
  return {
    position: { ...ball.position },
    velocity: { ...ball.velocity },
    angularVelocity: { ...ball.angularVelocity },
  };
}

export interface GameState {
  tick: number;
  format: MatchFormat;
  home: PlayerState[];
  away: PlayerState[];
  ball: BallState;
}

export const READY_DEPTH = TABLE.length / 2 + 0.5;

function team(controllers: readonly PlayerState["controller"][], side: 1 | -1): PlayerState[] {
  return controllers.map(
    (controller, index) => ({
      controller,
      position: {
        x: controllers.length === 1 ? 0 : side * (index === 0 ? -1 : 1) * TABLE.width / 4,
        y: 0,
        z: side * READY_DEPTH,
      },
      velocity: { x: 0, y: 0, z: 0 },
      stance: 0,
      yaw: side === 1 ? 0 : Math.PI,
    }),
  );
}

// A fresh, serializable pose for each local game. The ball starts at rest.
export function createGameState(format: MatchFormat): GameState {
  const lineup = localLineup(format);
  return {
    tick: 0,
    format,
    home: team(lineup.home, 1),
    away: team(lineup.away, -1),
    ball: {
      position: { x: 0, y: TABLE.height + BALL.radius, z: TABLE.length / 4 },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
    },
  };
}
