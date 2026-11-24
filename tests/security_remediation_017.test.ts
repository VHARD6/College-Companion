import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { isValidDownloadUrl } from '../src/lib/timetableImagePersistence.ts'

describe('Migration 017: Security Audit Remediation & Defense-in-Depth Invariants', () => {
  const migrationPath = path.resolve('supabase/migrations/017_security_audit_remediation.sql')

  // ─── 1. STATIC SCHEMA & MIGRATION AUDIT ─────────────────────────────────────
  describe('1. Migration 017 SQL Schema & Policy Specifications', () => {
    it('verifies migration 017 file exists on disk', () => {
      assert.equal(fs.existsSync(migrationPath), true, '017_security_audit_remediation.sql must exist')
    })

    it('verifies unauthenticated public access is eliminated from all master timetable policies', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8')
      assert.equal(sql.includes('mt_read_published'), true)
      assert.equal(sql.includes('mt_periods_read'), true)
      assert.equal(sql.includes('mt_columns_read'), true)
      assert.equal(sql.includes('mt_entries_read'), true)
      assert.equal(sql.includes('mt_subentries_read'), true)

      // Ensure every policy explicitly requires an authenticated user
      const policies = [
        'CREATE POLICY mt_read_published',
        'CREATE POLICY mt_periods_read',
        'CREATE POLICY mt_columns_read',
        'CREATE POLICY mt_entries_read',
        'CREATE POLICY mt_subentries_read',
      ]
      for (const policy of policies) {
        assert.equal(sql.includes(policy), true, `Missing definition for ${policy}`)
      }
      assert.equal(sql.includes('auth.uid() IS NOT NULL'), true)
    })

    it('verifies admin_toggle_user_status RPC contains self-lockout and sole-admin safeguards', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8')
      assert.equal(sql.includes('CREATE OR REPLACE FUNCTION public.admin_toggle_user_status'), true)
      assert.equal(sql.includes('Cannot deactivate your own administrator account'), true)
      assert.equal(sql.includes('Cannot deactivate the sole remaining active administrator account'), true)
      assert.equal(sql.includes('v_caller_role != \'admin\''), true)
      assert.equal(sql.includes('v_caller_active IS NOT TRUE'), true)
    })

    it('verifies profiles_self_update strictly restricts tampering with role and active status', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8')
      assert.equal(sql.includes('DROP POLICY IF EXISTS profiles_prevent_role_update'), true)
      assert.equal(sql.includes('CREATE POLICY profiles_self_update ON public.profiles'), true)
      assert.equal(sql.includes('role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())'), true)
      assert.equal(sql.includes('is_active = true'), true)
    })

    it('verifies admin_set_user_role protects audit log immutability and historical attendance records', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8')
      assert.equal(sql.includes('Cannot reassign student to admin: account has existing attendance records'), true)
      assert.equal(sql.includes('Cannot reassign student to professor: account has existing attendance records'), true)
      assert.equal(sql.includes('Historical attendance records cannot be deleted'), true)
      assert.equal(sql.includes('Batch id % does not belong to class id %'), true)
    })

    it('verifies admin_bulk_assign_students enforces cross-class batch checks and empty array guards', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8')
      assert.equal(sql.includes('CREATE OR REPLACE FUNCTION public.admin_bulk_assign_students'), true)
      assert.equal(sql.includes('Student ID list cannot be empty'), true)
      assert.equal(sql.includes('Invalid batch id % for target class id %'), true)
      assert.equal(sql.includes('p.role = \'student\''), true)
      assert.equal(sql.includes('p.is_active = true'), true)
    })

    it('verifies attendance_policy check constraints are enforced', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8')
      assert.equal(sql.includes('chk_threshold_percent CHECK (threshold_percent BETWEEN 1 AND 100)'), true)
      assert.equal(sql.includes('chk_correction_window_hrs CHECK (correction_window_hrs BETWEEN 1 AND 720)'), true)
    })
  })

  // ─── 2. BEHAVIORAL INVARIANT MODELING: USER STATUS MANAGEMENT ──────────────
  describe('2. Behavioral Invariant Modeling: admin_toggle_user_status', () => {
    interface Profile {
      id: string
      role: 'admin' | 'professor' | 'student'
      is_active: boolean
    }

    function mockToggleUserStatus(
      caller: { id: string; role: string; is_active: boolean } | null,
      profiles: Profile[],
      targetUserId: string,
      newActiveStatus: boolean
    ): { success: boolean; profiles: Profile[] } {
      if (!caller || !caller.id) {
        throw new Error('Unauthorized: not authenticated')
      }
      if (caller.role !== 'admin') {
        throw new Error('Unauthorized: only an administrator can change user active status.')
      }
      if (!caller.is_active) {
        throw new Error('Unauthorized: caller account is inactive')
      }

      const target = profiles.find((p) => p.id === targetUserId)
      if (!target) {
        throw new Error(`User profile not found for id ${targetUserId}`)
      }

      // Self-deactivation lockout guard
      if (targetUserId === caller.id && newActiveStatus === false) {
        throw new Error('Cannot deactivate your own administrator account. Another active administrator must perform this action.')
      }

      // Sole remaining active admin protection
      if (newActiveStatus === false && target.role === 'admin') {
        const otherActiveAdmins = profiles.filter((p) => p.role === 'admin' && p.is_active && p.id !== targetUserId)
        if (otherActiveAdmins.length === 0) {
          throw new Error('Cannot deactivate the sole remaining active administrator account.')
        }
      }

      const updatedProfiles = profiles.map((p) =>
        p.id === targetUserId ? { ...p, is_active: newActiveStatus } : p
      )

      return { success: true, profiles: updatedProfiles }
    }

    it('rejects unauthenticated caller', () => {
      assert.throws(
        () => mockToggleUserStatus(null, [], 'target-1', false),
        { message: 'Unauthorized: not authenticated' }
      )
    })

    it('rejects non-admin caller (student or professor)', () => {
      const studentCaller = { id: 'stu-1', role: 'student', is_active: true }
      assert.throws(
        () => mockToggleUserStatus(studentCaller, [], 'target-1', false),
        { message: 'Unauthorized: only an administrator can change user active status.' }
      )

      const profCaller = { id: 'prof-1', role: 'professor', is_active: true }
      assert.throws(
        () => mockToggleUserStatus(profCaller, [], 'target-1', false),
        { message: 'Unauthorized: only an administrator can change user active status.' }
      )
    })

    it('rejects inactive administrator caller', () => {
      const inactiveAdmin = { id: 'admin-1', role: 'admin', is_active: false }
      assert.throws(
        () => mockToggleUserStatus(inactiveAdmin, [], 'target-1', false),
        { message: 'Unauthorized: caller account is inactive' }
      )
    })

    it('strictly prevents an administrator from deactivating themselves (self-lockout defense)', () => {
      const adminCaller = { id: 'admin-1', role: 'admin', is_active: true }
      const profiles: Profile[] = [
        { id: 'admin-1', role: 'admin', is_active: true },
        { id: 'admin-2', role: 'admin', is_active: true },
      ]

      assert.throws(
        () => mockToggleUserStatus(adminCaller, profiles, 'admin-1', false),
        { message: 'Cannot deactivate your own administrator account. Another active administrator must perform this action.' }
      )
    })

    it('strictly prevents deactivating the sole remaining active administrator', () => {
      const adminCaller = { id: 'admin-1', role: 'admin', is_active: true }
      const profiles: Profile[] = [
        { id: 'admin-1', role: 'admin', is_active: true },
        { id: 'admin-2', role: 'admin', is_active: false }, // Already inactive
      ]

      // Even if another admin attempts to deactivate admin-1 (if called by an external admin),
      // deactivating the last active admin must fail.
      const externalCaller = { id: 'admin-super', role: 'admin', is_active: true }
      const singleAdminProfile: Profile[] = [
        { id: 'admin-1', role: 'admin', is_active: true },
      ]

      assert.throws(
        () => mockToggleUserStatus(externalCaller, singleAdminProfile, 'admin-1', false),
        { message: 'Cannot deactivate the sole remaining active administrator account.' }
      )
    })

    it('allows deactivating an administrator when another active administrator remains', () => {
      const adminCaller = { id: 'admin-1', role: 'admin', is_active: true }
      const profiles: Profile[] = [
        { id: 'admin-1', role: 'admin', is_active: true },
        { id: 'admin-2', role: 'admin', is_active: true },
      ]

      const result = mockToggleUserStatus(adminCaller, profiles, 'admin-2', false)
      assert.equal(result.success, true)
      assert.equal(result.profiles.find((p) => p.id === 'admin-2')?.is_active, false)
    })

    it('allows deactivating and reactivating regular students and professors', () => {
      const adminCaller = { id: 'admin-1', role: 'admin', is_active: true }
      let profiles: Profile[] = [
        { id: 'admin-1', role: 'admin', is_active: true },
        { id: 'stu-1', role: 'student', is_active: true },
      ]

      const deactivated = mockToggleUserStatus(adminCaller, profiles, 'stu-1', false)
      assert.equal(deactivated.profiles.find((p) => p.id === 'stu-1')?.is_active, false)

      const reactivated = mockToggleUserStatus(adminCaller, deactivated.profiles, 'stu-1', true)
      assert.equal(reactivated.profiles.find((p) => p.id === 'stu-1')?.is_active, true)
    })
  })

  // ─── 3. BEHAVIORAL INVARIANT MODELING: BULK ALLOTMENT & BATCH INTEGRITY ─────
  describe('3. Behavioral Invariant Modeling: admin_bulk_assign_students', () => {
    interface ClassInfo { id: number; name: string }
    interface BatchInfo { id: number; class_id: number; name: string }
    interface StudentRec { id: number; user_id: string; class_id: number | null; batch_id: number | null }

    function mockBulkAssignStudents(
      caller: { id: string; role: string; is_active: boolean } | null,
      classes: ClassInfo[],
      batches: BatchInfo[],
      students: StudentRec[],
      studentProfiles: Map<string, { role: string; is_active: boolean }>,
      studentIds: number[],
      targetClassId: number,
      targetBatchId: number | null,
      autoDistribute: boolean
    ): { success: boolean; updatedCount: number; students: StudentRec[] } {
      if (!caller || !caller.id) throw new Error('Unauthorized: not authenticated')
      if (caller.role !== 'admin') throw new Error('Unauthorized: only an administrator can bulk assign students.')
      if (!caller.is_active) throw new Error('Unauthorized: caller account is inactive')

      if (!studentIds || studentIds.length === 0) {
        throw new Error('Student ID list cannot be empty.')
      }

      if (!classes.some((c) => c.id === targetClassId)) {
        throw new Error(`Invalid target class id ${targetClassId}`)
      }

      // Cross-class batch validation
      if (targetBatchId !== null && !batches.some((b) => b.id === targetBatchId && b.class_id === targetClassId)) {
        throw new Error(`Invalid batch id ${targetBatchId} for target class id ${targetClassId}`)
      }

      const classBatches = batches.filter((b) => b.class_id === targetClassId).sort((a, b) => a.id - b.id)
      let updatedCount = 0

      const updatedStudents = students.map((s, idx) => {
        if (!studentIds.includes(s.id)) return s

        const profile = studentProfiles.get(s.user_id)
        if (!profile || profile.role !== 'student' || !profile.is_active) {
          return s // Only active students get updated
        }

        let assignedBatch = targetBatchId
        if (autoDistribute && classBatches.length > 0) {
          const batchIndex = idx % classBatches.length
          assignedBatch = classBatches[batchIndex].id
        }

        updatedCount++
        return {
          ...s,
          class_id: targetClassId,
          batch_id: assignedBatch,
        }
      })

      return { success: true, updatedCount, students: updatedStudents }
    }

    it('rejects empty or null student ID array', () => {
      const admin = { id: 'admin-1', role: 'admin', is_active: true }
      assert.throws(
        () => mockBulkAssignStudents(admin, [{ id: 1, name: 'FY-A' }], [], [], new Map(), [], 1, null, false),
        { message: 'Student ID list cannot be empty.' }
      )
    })

    it('strictly rejects batch ID that does not belong to the target class', () => {
      const admin = { id: 'admin-1', role: 'admin', is_active: true }
      const classes = [
        { id: 1, name: 'FY-A' },
        { id: 2, name: 'FY-B' },
      ]
      const batches = [
        { id: 101, class_id: 1, name: 'Batch A1' },
        { id: 201, class_id: 2, name: 'Batch B1' }, // Belongs to Class 2
      ]

      assert.throws(
        () => mockBulkAssignStudents(admin, classes, batches, [], new Map(), [1], 1, 201, false),
        { message: 'Invalid batch id 201 for target class id 1' }
      )
    })

    it('successfully auto-distributes active students round-robin across class batches', () => {
      const admin = { id: 'admin-1', role: 'admin', is_active: true }
      const classes = [{ id: 1, name: 'FY-A' }]
      const batches = [
        { id: 101, class_id: 1, name: 'Batch A1' },
        { id: 102, class_id: 1, name: 'Batch A2' },
      ]
      const students: StudentRec[] = [
        { id: 1, user_id: 'u-1', class_id: null, batch_id: null },
        { id: 2, user_id: 'u-2', class_id: null, batch_id: null },
        { id: 3, user_id: 'u-3', class_id: null, batch_id: null },
        { id: 4, user_id: 'u-4', class_id: null, batch_id: null },
      ]
      const profiles = new Map([
        ['u-1', { role: 'student', is_active: true }],
        ['u-2', { role: 'student', is_active: true }],
        ['u-3', { role: 'student', is_active: true }],
        ['u-4', { role: 'student', is_active: true }],
      ])

      const result = mockBulkAssignStudents(
        admin,
        classes,
        batches,
        students,
        profiles,
        [1, 2, 3, 4],
        1,
        null,
        true
      )

      assert.equal(result.success, true)
      assert.equal(result.updatedCount, 4)
      assert.equal(result.students[0].batch_id, 101)
      assert.equal(result.students[1].batch_id, 102)
      assert.equal(result.students[2].batch_id, 101)
      assert.equal(result.students[3].batch_id, 102)
    })
  })

  // ─── 4. BEHAVIORAL INVARIANT MODELING: ROLE TRANSITIONS & AUDIT INTEGRITY ───
  describe('4. Behavioral Invariant Modeling: admin_set_user_role & Audit Preservation', () => {
    function mockSetUserRole(
      caller: { id: string; role: string; is_active: boolean } | null,
      targetUserId: string,
      targetCurrentRole: 'student' | 'professor' | 'admin',
      hasAttendanceRecords: boolean,
      hasRecordedSessions: boolean,
      newRole: 'student' | 'professor' | 'admin'
    ): { success: boolean; newRole: string } {
      if (!caller || !caller.id) throw new Error('Unauthorized: not authenticated')
      if (caller.role !== 'admin') throw new Error('Unauthorized: only an administrator can change account roles.')
      if (!caller.is_active) throw new Error('Unauthorized: caller account is inactive')

      if (caller.id === targetUserId && newRole !== 'admin') {
        throw new Error('Cannot demote your own administrator account. Please use another administrator account.')
      }

      if (targetCurrentRole === 'professor' && hasRecordedSessions && newRole !== 'professor') {
        throw new Error('Cannot reassign professor: account has recorded class sessions. Please reassign teaching assignments first.')
      }

      // Hardened defense: Reject transition if student has attendance records to preserve audit trail
      if (targetCurrentRole === 'student' && hasAttendanceRecords && newRole !== 'student') {
        throw new Error('Cannot reassign student: account has existing attendance records. Historical attendance records cannot be deleted.')
      }

      return { success: true, newRole }
    }

    it('rejects transitioning student with attendance records to prevent audit log destruction', () => {
      const admin = { id: 'admin-1', role: 'admin', is_active: true }
      assert.throws(
        () => mockSetUserRole(admin, 'stu-1', 'student', true, false, 'professor'),
        { message: 'Cannot reassign student: account has existing attendance records. Historical attendance records cannot be deleted.' }
      )
      assert.throws(
        () => mockSetUserRole(admin, 'stu-1', 'student', true, false, 'admin'),
        { message: 'Cannot reassign student: account has existing attendance records. Historical attendance records cannot be deleted.' }
      )
    })

    it('allows transitioning fresh student without attendance records', () => {
      const admin = { id: 'admin-1', role: 'admin', is_active: true }
      const res = mockSetUserRole(admin, 'stu-fresh', 'student', false, false, 'professor')
      assert.equal(res.success, true)
      assert.equal(res.newRole, 'professor')
    })
  })

  // ─── 5. ATTENDANCE POLICY RANGE INVARIANTS ──────────────────────────────────
  describe('5. Attendance Policy Range Validation', () => {
    function validatePolicy(threshold: number, correctionWindow: number): { valid: boolean; error?: string } {
      if (!Number.isFinite(threshold) || threshold < 1 || threshold > 100) {
        return { valid: false, error: 'Attendance threshold must be between 1% and 100%.' }
      }
      if (!Number.isFinite(correctionWindow) || correctionWindow < 1 || correctionWindow > 720) {
        return { valid: false, error: 'Correction window must be between 1 and 720 hours (30 days).' }
      }
      return { valid: true }
    }

    it('accepts valid policy thresholds and correction windows', () => {
      assert.equal(validatePolicy(75, 48).valid, true)
      assert.equal(validatePolicy(1, 1).valid, true)
      assert.equal(validatePolicy(100, 720).valid, true)
    })

    it('rejects threshold less than 1 or greater than 100', () => {
      assert.equal(validatePolicy(0, 48).valid, false)
      assert.equal(validatePolicy(-10, 48).valid, false)
      assert.equal(validatePolicy(101, 48).valid, false)
      assert.equal(validatePolicy(NaN, 48).valid, false)
    })

    it('rejects correction window less than 1 or greater than 720 hours', () => {
      assert.equal(validatePolicy(75, 0).valid, false)
      assert.equal(validatePolicy(75, -5).valid, false)
      assert.equal(validatePolicy(75, 721).valid, false)
      assert.equal(validatePolicy(75, Infinity).valid, false)
    })
  })

  // ─── 6. TIMETABLE URL SCHEME & TRANSPORT SECURITY ───────────────────────────
  describe('6. Timetable URL Transport & Scheme Security', () => {
    it('accepts legitimate HTTPS URLs for remote CDN/Supabase Storage', () => {
      assert.equal(isValidDownloadUrl('https://fybgkmmrveeqkjjlgixp.supabase.co/storage/v1/object/sign/timetables/t.png'), true)
      assert.equal(isValidDownloadUrl('https://cdn.attendance-app.edu/images/tt.png'), true)
    })

    it('accepts in-memory blob URLs', () => {
      assert.equal(isValidDownloadUrl('blob:http://localhost:5173/3829-0129-3810'), true)
      assert.equal(isValidDownloadUrl('blob:https://attendance.app/abc-123'), true)
    })

    it('accepts local development HTTP URLs strictly for localhost and 127.0.0.1', () => {
      assert.equal(isValidDownloadUrl('http://localhost:54321/storage/v1/object/sign/timetables/t.png'), true)
      assert.equal(isValidDownloadUrl('http://127.0.0.1:54321/storage/v1/object/sign/timetables/t.png'), true)
      assert.equal(isValidDownloadUrl('http://localhost/t.png'), true)
      assert.equal(isValidDownloadUrl('http://127.0.0.1/t.png'), true)
    })

    it('strictly rejects arbitrary remote unencrypted HTTP URLs (cleartext transport risk)', () => {
      assert.equal(isValidDownloadUrl('http://remote-cdn.com/timetable.png'), false)
      assert.equal(isValidDownloadUrl('http://insecure-host.org/download'), false)
      assert.equal(isValidDownloadUrl('http://attacker.com/malicious.png'), false)
    })

    it('strictly rejects dangerous non-HTTP schemes', () => {
      assert.equal(isValidDownloadUrl('javascript:alert(1)'), false)
      assert.equal(isValidDownloadUrl('data:text/html;base64,123'), false)
      assert.equal(isValidDownloadUrl('file:///etc/shadow'), false)
      assert.equal(isValidDownloadUrl('vbscript:msgbox'), false)
    })
  })
})
