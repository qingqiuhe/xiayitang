export type BoardOrientation = 'tangent' | 'across_slope'

export interface TrackPose {
  x: number
  y: number
  /** Travel tangent angle in SVG degrees (0 = right, 90 = down, 180 = left). */
  tangentDeg: number
  /** Visual board rotation angle in SVG degrees. */
  boardDeg: number
  transform: string
}

/**
 * Computes visual board angle from a path segment's (dx, dy) vector.
 * - 'tangent': board nose follows the path tangent (linked turns).
 * - 'across_slope': board stays roughly perpendicular to the fall line (pendulum / sideslip),
 *   tilting gently (±14°) toward whichever lateral direction it is gliding.
 */
export function computeBoardAngle(
  dx: number,
  dy: number,
  orientation: BoardOrientation = 'tangent',
): { tangentDeg: number; boardDeg: number } {
  const tangentDeg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (orientation === 'across_slope') {
    const mag = Math.hypot(dx, dy)
    if (mag < 0.001) return { tangentDeg: 90, boardDeg: 0 }
    // Lateral ratio in [-1, 1]; negative = moving left, positive = moving right.
    const lateral = dx / mag
    // When gliding almost straight downhill (|lateral| < 0.12), keep board horizontal (0°).
    const gentleTilt = Math.abs(lateral) < 0.12 ? 0 : Math.sign(lateral) * Math.min(14, Math.abs(lateral) * 15)
    return { tangentDeg, boardDeg: gentleTilt }
  }
  return { tangentDeg, boardDeg: tangentDeg }
}

/**
 * Normalizes a travel/nose angle into [0, 180] representing downhill-facing hemisphere
 * (0 = right/across, 90 = straight downhill, 180 = left/across).
 */
export function normalizeDownhillDeg(deg: number): number {
  let d = ((deg % 360) + 360) % 360
  if (d > 180) d = 360 - d
  return Math.min(180, Math.max(0, d))
}

export function describeNoseDirection(deg: number): string {
  const norm = normalizeDownhillDeg(deg)
  const distFromDown = Math.abs(90 - norm)
  if (distFromDown <= 18) return '朝向坡下'
  if (distFromDown <= 42) return '偏向坡下'
  return '转向坡侧'
}

export function sampleTrackPose(
  path: SVGPathElement,
  tRaw: number,
  orientation: BoardOrientation = 'tangent',
): TrackPose {
  const len = path.getTotalLength()
  if (len <= 0) {
    return { x: 0, y: 0, tangentDeg: 90, boardDeg: 0, transform: 'translate(0 0)' }
  }
  const t = Math.min(0.995, Math.max(0.005, tRaw))
  const d = t * len
  const p = path.getPointAtLength(d)
  const before = path.getPointAtLength(Math.max(0, d - 2))
  const after = path.getPointAtLength(Math.min(len, d + 2))
  const { tangentDeg, boardDeg } = computeBoardAngle(
    after.x - before.x,
    after.y - before.y,
    orientation,
  )
  return {
    x: p.x,
    y: p.y,
    tangentDeg,
    boardDeg,
    transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${boardDeg.toFixed(1)})`,
  }
}
