import { BALL, TABLE, type Vector3 } from "./world";

const TOP = TABLE.height + TABLE.netHeight;
const RADIUS = BALL.radius;

// First contact along a straight flight segment above the table, between sidelines.
// The net is a thin sheet with a rounded clearance boundary at the top. No impulse.
export function netContactFraction(start: Vector3, end: Vector3): number | undefined {
  if (Math.min(start.y, end.y) > TOP + RADIUS)
    return;
  const y = start.y - TOP;
  const z = start.z;
  const dy = end.y - start.y;
  const dz = end.z - z;
  if (Math.hypot(Math.max(0, y), z) <= RADIUS)
    return 0;

  // The face on the incoming side.
  if (dz !== 0 && Math.abs(z) > RADIUS) {
    const time = (Math.sign(z) * RADIUS - z) / dz;
    if (time >= 0 && time <= 1 && y + time * dy <= 0)
      return time;
  }

  // A fast or shallow segment can cross the top cord with both endpoints clear.
  const a = dy * dy + dz * dz;
  const b = y * dy + z * dz;
  const c = y * y + z * z - RADIUS * RADIUS;
  const discriminant = b * b - a * c;
  if (a === 0 || b >= 0 || discriminant < 0)
    return;
  const time = c / (Math.sqrt(discriminant) - b);
  return time <= 1 ? time : undefined;
}
