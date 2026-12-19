import type { EditorSegment } from "@/lib/editorSegments"

const HIT_EPS = 0.04
const LEAD_EPS = 0.05

export function segmentIndexAtTime(segments: EditorSegment[], time: number): number {
  return segments.findIndex((seg) => time >= seg.start - HIT_EPS && time <= seg.end + HIT_EPS)
}

/** Snap a source-time seek onto the nearest kept range. */
export function nearestKeepTime(
  segments: EditorSegment[],
  time: number,
): { index: number; time: number } {
  if (segments.length === 0) return { index: 0, time }
  const hit = segmentIndexAtTime(segments, time)
  if (hit >= 0) {
    const seg = segments[hit]!
    return { index: hit, time: Math.min(seg.end, Math.max(seg.start, time)) }
  }

  let bestIndex = 0
  let bestTime = segments[0]!.start
  let bestDist = Number.POSITIVE_INFINITY
  segments.forEach((seg, index) => {
    const clamped = time < seg.start ? seg.start : time > seg.end ? seg.end : time
    const dist = Math.abs(clamped - time)
    if (dist < bestDist) {
      bestDist = dist
      bestIndex = index
      bestTime = clamped
    }
  })
  return { index: bestIndex, time: bestTime }
}

export type JumpCutAdvance =
  | { kind: "stay" }
  | { kind: "seek"; index: number; time: number }
  | { kind: "end"; time: number }

/** Follow output order: when a keep-range ends, jump to the next part or stop. */
export function advanceJumpCut(
  segments: EditorSegment[],
  index: number,
  time: number,
): JumpCutAdvance {
  const seg = segments[index] ?? segments[0]
  if (!seg) return { kind: "stay" }
  if (time < seg.start - LEAD_EPS) return { kind: "seek", index, time: seg.start }
  if (time >= seg.end - HIT_EPS) {
    const next = segments[index + 1]
    if (next) return { kind: "seek", index: index + 1, time: next.start }
    return { kind: "end", time: seg.end }
  }
  return { kind: "stay" }
}

/** Source-time gaps that will not appear in the joined cut. */
export function discardedRanges(segments: EditorSegment[], duration: number): EditorSegment[] {
  if (duration <= 0) return []
  const kept = [...segments]
    .map((seg) => ({ start: Math.max(0, seg.start), end: Math.min(duration, seg.end) }))
    .filter((seg) => seg.end > seg.start)
    .sort((a, b) => a.start - b.start)

  const gaps: EditorSegment[] = []
  let cursor = 0
  for (const seg of kept) {
    if (seg.start > cursor + HIT_EPS) gaps.push({ start: cursor, end: seg.start })
    cursor = Math.max(cursor, seg.end)
  }
  if (duration > cursor + HIT_EPS) gaps.push({ start: cursor, end: duration })
  return gaps
}
