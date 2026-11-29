import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  calcPercent,
  calcSkippable,
  calcNeeded,
  calcWhatIf,
  classifyStatus,
  computeSubjectAttendanceSummaries,
  calcAttendanceStreak,
  calcWhatIfSummary,
} from '../src/lib/attendance.ts'

describe('Attendance Formulas & Edge Cases Test Suite', () => {
  describe('calcPercent', () => {
    it('returns null when zero classes have been held', () => {
      assert.equal(calcPercent(0, 0), null)
    })

    it('calculates 100% when all classes are attended', () => {
      assert.equal(calcPercent(10, 10), 100)
    })

    it('calculates 0% when zero classes attended out of held', () => {
      assert.equal(calcPercent(0, 5), 0)
    })

    it('rounds to 1 decimal place', () => {
      // 2 / 3 = 66.666... -> 66.7
      assert.equal(calcPercent(2, 3), 66.7)
      // 1 / 3 = 33.333... -> 33.3
      assert.equal(calcPercent(1, 3), 33.3)
      // 3 / 4 = 75.0
      assert.equal(calcPercent(3, 4), 75)
    })
  })

  describe('calcSkippable', () => {
    it('returns 0 when 0 classes have been held', () => {
      assert.equal(calcSkippable(0, 0, 75), 0)
    })

    it('returns 0 when threshold is 0 or negative', () => {
      assert.equal(calcSkippable(5, 5, 0), 0)
    })

    it('correctly calculates skippable classes for high attendance', () => {
      // 9 out of 10 attended (90%). At 75%:
      // floor(900 / 75 - 10) = floor(12 - 10) = 2.
      // If student skips 2: 9 / 12 = 75%. Still safe.
      assert.equal(calcSkippable(9, 10, 75), 2)
    })

    it('clamps to 0 when currently below threshold', () => {
      // 6 out of 10 attended (60%). Cannot skip any classes.
      assert.equal(calcSkippable(6, 10, 75), 0)
    })

    it('returns 0 when exactly at threshold', () => {
      // 3 out of 4 attended (75%).
      // floor(300 / 75 - 4) = floor(4 - 4) = 0.
      assert.equal(calcSkippable(3, 4, 75), 0)
    })
  })

  describe('calcNeeded', () => {
    it('returns 0 when 0 classes have been held', () => {
      assert.equal(calcNeeded(0, 0, 75), 0)
    })

    it('returns 0 when current percentage is already at or above threshold', () => {
      assert.equal(calcNeeded(9, 10, 75), 0)
      assert.equal(calcNeeded(3, 4, 75), 0)
    })

    it('calculates exact consecutive classes needed to recover', () => {
      // 6 out of 10 attended (60%), threshold 75%
      // ceil((75 * 10 - 100 * 6) / 25) = ceil(150 / 25) = 6.
      // Attending 6 more: (6 + 6) / (10 + 6) = 12 / 16 = 75%.
      assert.equal(calcNeeded(6, 10, 75), 6)
    })

    it('handles student with 0 attended out of 2 held', () => {
      // 0 / 2. threshold 75%
      // ceil((150 - 0) / 25) = 6.
      // Attending 6 more: 6 / 8 = 75%.
      assert.equal(calcNeeded(0, 2, 75), 6)
    })

    it('returns Infinity when threshold is 100% and a class was missed', () => {
      assert.equal(calcNeeded(4, 5, 100), Infinity)
    })
  })

  describe('calcWhatIf', () => {
    it('projects percentage after attending more classes', () => {
      // 6 attended out of 10 held. If 2 more held and 2 attended: 8 / 12 = 66.7%
      assert.equal(calcWhatIf(6, 10, 2, 2), 66.7)
    })

    it('projects percentage after missing more classes', () => {
      // 6 attended out of 10 held. If 2 more held and 0 attended: 6 / 12 = 50.0%
      assert.equal(calcWhatIf(6, 10, 2, 0), 50)
    })
  })

  describe('classifyStatus', () => {
    it('returns unknown when percent is null', () => {
      assert.equal(classifyStatus(null, 75), 'unknown')
    })

    it('returns safe when percent is at or above threshold', () => {
      assert.equal(classifyStatus(75, 75), 'safe')
      assert.equal(classifyStatus(85.5, 75), 'safe')
    })

    it('returns warning when percent is within 10% below threshold', () => {
      assert.equal(classifyStatus(74.9, 75), 'warning')
      assert.equal(classifyStatus(65, 75), 'warning')
    })

    it('returns danger when percent is more than 10% below threshold', () => {
      assert.equal(classifyStatus(64.9, 75), 'danger')
      assert.equal(classifyStatus(30, 75), 'danger')
      assert.equal(classifyStatus(0, 75), 'danger')
    })
  })

  describe('computeSubjectAttendanceSummaries (O(1) Batched Aggregation)', () => {
    const sub1 = { id: 1, name: 'Data Structures', code: 'CS301', type: 'theory' }
    const sub2 = { id: 2, name: 'DS Lab', code: 'CS311', type: 'practical' }

    const assignments = [
      { id: 10, subjects: sub1, batch_id: null },
      { id: 20, subjects: sub2, batch_id: 1 },
    ]

    it('returns empty array when assignments list is empty', () => {
      const result = computeSubjectAttendanceSummaries([], [], [], 75)
      assert.deepEqual(result, [])
    })

    it('handles subjects with 0 sessions held cleanly with null percentage', () => {
      const result = computeSubjectAttendanceSummaries(assignments, [], [], 75)
      assert.equal(result.length, 2)
      assert.equal(result[0].held, 0)
      assert.equal(result[0].attended, 0)
      assert.equal(result[0].percent, null)
      assert.equal(result[0].status, 'unknown')

      assert.equal(result[1].held, 0)
      assert.equal(result[1].attended, 0)
      assert.equal(result[1].percent, null)
      assert.equal(result[1].status, 'unknown')
    })

    it('correctly maps sessions and present records to respective assignments', () => {
      const sessions = [
        // Assignment 10: 4 sessions
        { id: 101, teaching_assignment_id: 10 },
        { id: 102, teaching_assignment_id: 10 },
        { id: 103, teaching_assignment_id: 10 },
        { id: 104, teaching_assignment_id: 10 },
        // Assignment 20: 2 sessions
        { id: 201, teaching_assignment_id: 20 },
        { id: 202, teaching_assignment_id: 20 },
      ]

      const records = [
        // Attended 3 out of 4 for Assignment 10
        { session_id: 101, status: 'present' },
        { session_id: 102, status: 'present' },
        { session_id: 103, status: 'present' },
        { session_id: 104, status: 'absent' }, // Not counted!
        // Attended 1 out of 2 for Assignment 20
        { session_id: 201, status: 'present' },
        { session_id: 202, status: 'absent' },
      ]

      const result = computeSubjectAttendanceSummaries(assignments, sessions, records, 75)
      assert.equal(result.length, 2)

      // Sub 1: 3/4 = 75% -> safe
      assert.equal(result[0].held, 4)
      assert.equal(result[0].attended, 3)
      assert.equal(result[0].percent, 75)
      assert.equal(result[0].status, 'safe')

      // Sub 2: 1/2 = 50% -> danger
      assert.equal(result[1].held, 2)
      assert.equal(result[1].attended, 1)
      assert.equal(result[1].percent, 50)
      assert.equal(result[1].status, 'danger')
    })

    it('ignores present records from unrelated sessions not belonging to the student assignments', () => {
      const sessions = [
        { id: 101, teaching_assignment_id: 10 },
      ]
      const records = [
        { session_id: 101, status: 'present' },
        { session_id: 999, status: 'present' }, // Unrelated session!
      ]

      const result = computeSubjectAttendanceSummaries(assignments, sessions, records, 75)
      assert.equal(result[0].held, 1)
      assert.equal(result[0].attended, 1)
      assert.equal(result[0].percent, 100)
    })
  })

  describe('calcAttendanceStreak', () => {
    it('returns zero streaks for empty input', () => {
      assert.deepEqual(calcAttendanceStreak([]), { currentStreak: 0, longestStreak: 0 })
    })

    it('computes current and longest streaks from newest-first statuses', () => {
      assert.deepEqual(
        calcAttendanceStreak(['present', 'present', 'absent', 'present', 'present', 'present']),
        { currentStreak: 2, longestStreak: 3 }
      )
    })

    it('returns currentStreak 0 when most recent class was absent', () => {
      assert.deepEqual(
        calcAttendanceStreak(['absent', 'present', 'present']),
        { currentStreak: 0, longestStreak: 2 }
      )
    })
  })

  describe('calcWhatIfSummary', () => {
    it('projects attending and skipping classes together', () => {
      // 6/10 (60%). Attend 4, skip 0 -> 10/14 = 71.4% (warning), needs 2 more to reach 75%
      const res = calcWhatIfSummary(6, 10, 4, 0, 75)
      assert.equal(res.projectedAttended, 10)
      assert.equal(res.projectedHeld, 14)
      assert.equal(res.projectedPercent, 71.4)
      assert.equal(res.status, 'warning')
      assert.equal(res.skippableAfter, 0)
      assert.equal(res.neededAfter, 2)
    })

    it('computes skippable classes when projection crosses above threshold', () => {
      // 9/10 (90%). Attend 3, skip 1 -> 12/14 = 85.7% (safe), can skip 2 more (floor(1200/75 - 14) = 2)
      const res = calcWhatIfSummary(9, 10, 3, 1, 75)
      assert.equal(res.projectedAttended, 12)
      assert.equal(res.projectedHeld, 14)
      assert.equal(res.projectedPercent, 85.7)
      assert.equal(res.status, 'safe')
      assert.equal(res.skippableAfter, 2)
      assert.equal(res.neededAfter, 0)
    })

    it('clamps negative simulation inputs to 0 safely', () => {
      const res = calcWhatIfSummary(5, 10, -3, NaN, 75)
      assert.equal(res.projectedAttended, 5)
      assert.equal(res.projectedHeld, 10)
      assert.equal(res.projectedPercent, 50)
    })
  })
})

