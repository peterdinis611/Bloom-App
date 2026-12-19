import { describe, expect, it } from "vitest"
import {
  advanceJumpCut,
  discardedRanges,
  nearestKeepTime,
  segmentIndexAtTime,
} from "@/lib/editorPlayback"

const parts = [
  { start: 0, end: 4 },
  { start: 8, end: 12 },
  { start: 16, end: 20 },
]

describe("editorPlayback", () => {
  it("finds the keep range under the playhead", () => {
    expect(segmentIndexAtTime(parts, 9)).toBe(1)
    expect(segmentIndexAtTime(parts, 6)).toBe(-1)
  })

  it("snaps a seek in a gap to the nearest keep edge", () => {
    expect(nearestKeepTime(parts, 6)).toEqual({ index: 0, time: 4 })
    expect(nearestKeepTime(parts, 7.2)).toEqual({ index: 1, time: 8 })
  })

  it("jumps to the next output part at the end of a keep range", () => {
    expect(advanceJumpCut(parts, 0, 3.99)).toEqual({ kind: "seek", index: 1, time: 8 })
    expect(advanceJumpCut(parts, 2, 19.98)).toEqual({ kind: "end", time: 20 })
    expect(advanceJumpCut(parts, 1, 10)).toEqual({ kind: "stay" })
  })

  it("follows reordered output instead of source chronology", () => {
    const reordered = [
      { start: 16, end: 20 },
      { start: 0, end: 4 },
    ]
    expect(advanceJumpCut(reordered, 0, 19.99)).toEqual({ kind: "seek", index: 1, time: 0 })
  })

  it("lists discarded source gaps", () => {
    expect(discardedRanges(parts, 20)).toEqual([
      { start: 4, end: 8 },
      { start: 12, end: 16 },
    ])
  })
})
