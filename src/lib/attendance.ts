/**
 * Core attendance formulas.
 * These are pure functions — no side effects, easy to test.
 */

/**
 * Calculate current attendance percentage.
 * Returns null if no classes have been held yet, or on invalid non-finite/negative inputs.
 */
export function calcPercent(attended: number, held: number): number | null {
  if (!Number.isFinite(attended) || !Number.isFinite(held) || held <= 0 || attended < 0) {
    return null
  }
  return Math.round((attended / held) * 100 * 10) / 10  // 1 decimal place
}

/**
 * How many more classes can the student skip and still stay at or above threshold?
 * Formula: floor(attended * 100 / threshold - held)
 * Clamps at 0 (can't be negative).
 */
export function calcSkippable(attended: number, held: number, threshold: number): number {
  if (!Number.isFinite(attended) || !Number.isFinite(held) || !Number.isFinite(threshold)) return 0
  if (held <= 0 || threshold <= 0 || attended < 0) return 0
  const raw = Math.floor((attended * 100) / threshold - held)
  return Math.max(0, raw)
}

/**
 * How many consecutive classes must the student attend to reach the threshold?
 * Only meaningful when currently below threshold.
 * Formula: ceil((threshold * held - 100 * attended) / (100 - threshold))
 */
export function calcNeeded(attended: number, held: number, threshold: number): number {
  if (!Number.isFinite(attended) || !Number.isFinite(held) || !Number.isFinite(threshold)) return 0
  if (threshold >= 100) return Infinity  // impossible or edge case
  if (threshold <= 0 || held <= 0 || attended < 0) return 0
  const raw = Math.ceil((threshold * held - 100 * attended) / (100 - threshold))
  return Math.max(0, raw)
}

/**
 * What-if: project percentage after attending or missing `n` more classes.
 */
export function calcWhatIf(
  attended: number,
  held: number,
  additionalHeld: number,
  additionalAttended: number
): number | null {
  if (
    !Number.isFinite(attended) ||
    !Number.isFinite(held) ||
    !Number.isFinite(additionalHeld) ||
    !Number.isFinite(additionalAttended) ||
    additionalHeld < 0 ||
    additionalAttended < 0
  ) {
    return null
  }
  const newHeld = held + additionalHeld
  const newAttended = attended + additionalAttended
  return calcPercent(newAttended, newHeld)
}

/**
 * Classify a percentage relative to the threshold for color coding.
 */
export function classifyStatus(
  percent: number | null,
  threshold: number
): 'safe' | 'warning' | 'danger' | 'unknown' {
  if (percent === null || !Number.isFinite(percent) || !Number.isFinite(threshold)) return 'unknown'
  if (percent >= threshold) return 'safe'
  if (percent >= threshold - 10) return 'warning'  // within 10% of threshold
  return 'danger'
}

export interface RawSessionRef {
  id: number
  teaching_assignment_id: number
}

export interface RawAttendanceRecordRef {
  session_id: number
  status: string
}

export interface AssignmentWithSubject {
  id: number
  batch_id?: number | null
  subjects: unknown
}

/**
 * Computes per-subject attendance summaries in constant O(1) database queries
 * by joining sessions and attendance records in-memory, eliminating client-side N+1 roundtrips.
 */
export function computeSubjectAttendanceSummaries(
  relevantAssignments: AssignmentWithSubject[],
  sessions: RawSessionRef[],
  presentRecords: RawAttendanceRecordRef[],
  threshold: number
): import('../types').SubjectAttendanceSummary[] {
  // Index session IDs where this student was marked present
  const presentSessionIds = new Set<number>()
  for (const record of presentRecords) {
    if (record.status === 'present') {
      presentSessionIds.add(record.session_id)
    }
  }

  // Index sessions by teaching_assignment_id
  const sessionsByAssignment = new Map<number, RawSessionRef[]>()
  for (const sess of sessions) {
    const list = sessionsByAssignment.get(sess.teaching_assignment_id)
    if (list) {
      list.push(sess)
    } else {
      sessionsByAssignment.set(sess.teaching_assignment_id, [sess])
    }
  }

  // Compute summary per assignment
  const summaries: import('../types').SubjectAttendanceSummary[] = []
  for (const assignment of relevantAssignments) {
    const subject = assignment.subjects as any
    const assignmentSessions = sessionsByAssignment.get(assignment.id) ?? []
    const held = assignmentSessions.length
    let attended = 0

    for (const sess of assignmentSessions) {
      if (presentSessionIds.has(sess.id)) {
        attended++
      }
    }

    const percent = calcPercent(attended, held)
    summaries.push({
      subject,
      attended,
      held,
      percent,
      status: classifyStatus(percent, threshold) as 'safe' | 'warning' | 'danger',
    })
  }

  return summaries
}

export interface StreakResult {
  currentStreak: number
  longestStreak: number
}

/**
 * Computes current and longest consecutive 'present' streaks from a
 * newest-first list of session statuses.
 */
export function calcAttendanceStreak(statusesNewestFirst: ReadonlyArray<string>): StreakResult {
  if (!Array.isArray(statusesNewestFirst) || statusesNewestFirst.length === 0) {
    return { currentStreak: 0, longestStreak: 0 }
  }

  let currentStreak = 0
  let countingCurrent = true
  let running = 0
  let longestStreak = 0

  for (const status of statusesNewestFirst) {
    if (status === 'present') {
      if (countingCurrent) currentStreak++
      running++
      if (running > longestStreak) longestStreak = running
    } else {
      countingCurrent = false
      running = 0
    }
  }

  return { currentStreak, longestStreak }
}

export interface WhatIfSummary {
  projectedAttended: number
  projectedHeld: number
  projectedPercent: number | null
  status: 'safe' | 'warning' | 'danger' | 'unknown'
  skippableAfter: number
  neededAfter: number
}

/**
 * Simulates attendance metrics after attending `addAttend` and missing `addSkip` upcoming classes.
 */
export function calcWhatIfSummary(
  attended: number,
  held: number,
  addAttend: number,
  addSkip: number,
  threshold: number
): WhatIfSummary {
  const safeAttend = Number.isFinite(addAttend) && addAttend > 0 ? Math.floor(addAttend) : 0
  const safeSkip = Number.isFinite(addSkip) && addSkip > 0 ? Math.floor(addSkip) : 0
  const additionalHeld = safeAttend + safeSkip

  const projectedAttended = (Number.isFinite(attended) && attended >= 0 ? attended : 0) + safeAttend
  const projectedHeld = (Number.isFinite(held) && held >= 0 ? held : 0) + additionalHeld
  const projectedPercent = calcWhatIf(attended, held, additionalHeld, safeAttend)
  const status = classifyStatus(projectedPercent, threshold)
  const skippableAfter = calcSkippable(projectedAttended, projectedHeld, threshold)
  const neededAfter = calcNeeded(projectedAttended, projectedHeld, threshold)

  return {
    projectedAttended,
    projectedHeld,
    projectedPercent,
    status,
    skippableAfter,
    neededAfter,
  }
}

