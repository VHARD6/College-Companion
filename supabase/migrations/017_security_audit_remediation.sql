-- ─────────────────────────────────────────────────────────────
-- MIGRATION 017: Security Audit Remediation & Defense-in-Depth Hardening
--
-- 1. AUTHENTICATION & ACCESS CONTROL FOR MASTER TIMETABLES:
--    - Eliminates unauthenticated (public/anon) information disclosure on
--      master_timetables, master_timetable_periods, master_timetable_columns,
--      master_timetable_entries, and master_timetable_subentries.
--    - Enforces auth.uid() IS NOT NULL on all published master timetable queries.
--
-- 2. SECURE USER STATUS LIFECYCLE (ATOMIC RPC & SELF-LOCKOUT GUARD):
--    - Implements public.admin_toggle_user_status(p_user_id UUID, p_is_active BOOLEAN).
--    - Strictly checks that caller is an active administrator.
--    - Prevents administrator self-deactivation lockout.
--    - Prevents deactivation of the sole remaining active administrator.
--    - Replaces permissive/flawed profiles_prevent_role_update policy with
--      a strict, tamper-proof profiles_self_update policy.
--
-- 3. AUDIT LOG & HISTORICAL ATTENDANCE INTEGRITY IN admin_set_user_role:
--    - Prevents destructive deletion of historical attendance records and
--      append-only audit logs when reassigning a student who already has recorded attendance.
--    - Enforces cross-relation validation (class and batch matching) when reassigning roles.
--
-- 4. BATCH INTEGRITY & ERROR RESILIENCE IN admin_bulk_assign_students:
--    - Enforces cross-class batch validation: ensures target batch_id strictly belongs
--      to target class_id, preventing orphaned or mismatched batch allocations.
--    - Validates student ID array boundaries and restricts bulk allocation to active student accounts.
--
-- 5. RANGE CHECK CONSTRAINTS ON ATTENDANCE POLICY:
--    - Adds check constraints to prevent division-by-zero, negative, or out-of-range policies:
--      * threshold_percent BETWEEN 1 AND 100
--      * correction_window_hrs BETWEEN 1 AND 720
-- ─────────────────────────────────────────────────────────────

-- ─── 1. ELIMINATE UNAUTHENTICATED ACCESS TO MASTER TIMETABLES ─

DROP POLICY IF EXISTS mt_read_published ON public.master_timetables;
CREATE POLICY mt_read_published ON public.master_timetables
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (status = 'published' OR public.get_my_role() = 'admin')
  );

DROP POLICY IF EXISTS mt_periods_read ON public.master_timetable_periods;
CREATE POLICY mt_periods_read ON public.master_timetable_periods
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.master_timetables mt
      WHERE mt.id = timetable_id
        AND (mt.status = 'published' OR public.get_my_role() = 'admin')
    )
  );

DROP POLICY IF EXISTS mt_columns_read ON public.master_timetable_columns;
CREATE POLICY mt_columns_read ON public.master_timetable_columns
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.master_timetables mt
      WHERE mt.id = timetable_id
        AND (mt.status = 'published' OR public.get_my_role() = 'admin')
    )
  );

DROP POLICY IF EXISTS mt_entries_read ON public.master_timetable_entries;
CREATE POLICY mt_entries_read ON public.master_timetable_entries
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.master_timetables mt
      WHERE mt.id = timetable_id
        AND (mt.status = 'published' OR public.get_my_role() = 'admin')
    )
  );

DROP POLICY IF EXISTS mt_subentries_read ON public.master_timetable_subentries;
CREATE POLICY mt_subentries_read ON public.master_timetable_subentries
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.master_timetable_entries mte
      JOIN public.master_timetables mt ON mt.id = mte.timetable_id
      WHERE mte.id = entry_id
        AND (mt.status = 'published' OR public.get_my_role() = 'admin')
    )
  );


-- ─── 2. ATOMIC USER STATUS MANAGEMENT RPC (admin_toggle_user_status) ──

CREATE OR REPLACE FUNCTION public.admin_toggle_user_status(
  p_user_id UUID,
  p_is_active BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_active BOOLEAN;
  v_target_profile RECORD;
  v_active_admin_count INT;
BEGIN
  -- 1. Authorization check: caller must be an active administrator
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: not authenticated';
  END IF;

  SELECT role, is_active INTO v_caller_role, v_caller_active
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_caller_role IS NULL OR v_caller_role != 'admin' THEN
    RAISE EXCEPTION 'Unauthorized: only an administrator can change user active status.';
  END IF;

  IF v_caller_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Unauthorized: caller account is inactive';
  END IF;

  -- 2. Fetch target profile
  SELECT * INTO v_target_profile
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found for id %', p_user_id;
  END IF;

  -- 3. Self-deactivation lockout prevention
  IF p_user_id = auth.uid() AND p_is_active IS FALSE THEN
    RAISE EXCEPTION 'Cannot deactivate your own administrator account. Another active administrator must perform this action.';
  END IF;

  -- 4. Sole active administrator protection
  IF p_is_active IS FALSE AND v_target_profile.role = 'admin' THEN
    SELECT COUNT(*) INTO v_active_admin_count
    FROM public.profiles
    WHERE role = 'admin' AND is_active = true AND id != p_user_id;

    IF v_active_admin_count = 0 THEN
      RAISE EXCEPTION 'Cannot deactivate the sole remaining active administrator account.';
    END IF;
  END IF;

  -- 5. Apply status update
  UPDATE public.profiles
  SET is_active = p_is_active
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'user_id', p_user_id,
    'is_active', p_is_active
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_toggle_user_status(UUID, BOOLEAN) TO authenticated;


-- ─── 3. TIGHTEN PROFILES RLS POLICIES ─────────────────────────

-- Drop flawed legacy policy from migration 004
DROP POLICY IF EXISTS profiles_prevent_role_update ON public.profiles;

-- Strict self-update policy: allows regular users to update only their display name
CREATE POLICY profiles_self_update ON public.profiles
  FOR UPDATE
  USING (id = auth.uid() AND is_active = true)
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_active = true
  );


-- ─── 4. HARDEN admin_set_user_role (ATTENDANCE & RELATION INTEGRITY) ──

CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_user_id UUID,
  p_new_role TEXT,
  p_roll_no TEXT DEFAULT NULL,
  p_class_id INT DEFAULT NULL,
  p_batch_id INT DEFAULT NULL,
  p_department_id INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_active BOOLEAN;
  v_target_profile RECORD;
  v_prof_id INT;
  v_student_id INT;
  v_dept_id INT;
  v_roll_no TEXT;
BEGIN
  -- 1. Authorization checks: Caller must be an active administrator
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: not authenticated';
  END IF;

  SELECT role, is_active INTO v_caller_role, v_caller_active
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_caller_role IS NULL OR v_caller_role != 'admin' THEN
    RAISE EXCEPTION 'Unauthorized: only an administrator can change account roles.';
  END IF;

  IF v_caller_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Unauthorized: caller account is inactive';
  END IF;

  -- 2. Validate new role argument
  IF p_new_role NOT IN ('student', 'professor', 'admin') THEN
    RAISE EXCEPTION 'Invalid role: %. Must be student, professor, or admin.', p_new_role;
  END IF;

  -- 3. Fetch target user profile
  SELECT * INTO v_target_profile
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user profile not found for id %', p_user_id;
  END IF;

  -- 4. Prevent administrator self-demotion lockout
  IF p_user_id = auth.uid() AND p_new_role != 'admin' THEN
    RAISE EXCEPTION 'Cannot demote your own administrator account. Please use another administrator account.';
  END IF;

  -- 5. Existing auxiliary record IDs
  SELECT id INTO v_prof_id FROM public.professors WHERE user_id = p_user_id;
  SELECT id INTO v_student_id FROM public.students WHERE user_id = p_user_id;

  -- ─── TRANSITION TO ADMIN ──────────────────────────────────
  IF p_new_role = 'admin' THEN
    -- Check professor recorded sessions
    IF v_prof_id IS NOT NULL THEN
      IF EXISTS (
        SELECT 1 FROM public.teaching_assignments ta
        JOIN public.sessions s ON s.teaching_assignment_id = ta.id
        WHERE ta.professor_id = v_prof_id
      ) THEN
        RAISE EXCEPTION 'Cannot reassign professor to admin: account has recorded class sessions. Please reassign teaching assignments first.';
      END IF;

      DELETE FROM public.master_timetable_subentries WHERE professor_id = v_prof_id;
      DELETE FROM public.timetable_slots
      WHERE teaching_assignment_id IN (
        SELECT id FROM public.teaching_assignments WHERE professor_id = v_prof_id
      );
      DELETE FROM public.teaching_assignments WHERE professor_id = v_prof_id;
      DELETE FROM public.professors WHERE user_id = p_user_id;
    END IF;

    -- Check student recorded attendance
    IF v_student_id IS NOT NULL THEN
      IF EXISTS (SELECT 1 FROM public.attendance_records WHERE student_id = v_student_id) THEN
        RAISE EXCEPTION 'Cannot reassign student to admin: account has existing attendance records. Historical attendance records cannot be deleted.';
      END IF;

      DELETE FROM public.students WHERE user_id = p_user_id;
    END IF;

    -- Update profile role to admin
    UPDATE public.profiles
    SET role = 'admin'
    WHERE id = p_user_id;

  -- ─── TRANSITION TO PROFESSOR ──────────────────────────────
  ELSIF p_new_role = 'professor' THEN
    -- Resolve department
    IF p_department_id IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM public.departments WHERE id = p_department_id) THEN
        RAISE EXCEPTION 'Invalid department id %', p_department_id;
      END IF;
      v_dept_id := p_department_id;
    ELSE
      SELECT department_id INTO v_dept_id FROM public.professors WHERE user_id = p_user_id;
      IF v_dept_id IS NULL THEN
        SELECT id INTO v_dept_id FROM public.departments ORDER BY id LIMIT 1;
      END IF;
    END IF;

    IF v_dept_id IS NULL THEN
      RAISE EXCEPTION 'Department assignment is required for professor role.';
    END IF;

    -- Check student recorded attendance
    IF v_student_id IS NOT NULL THEN
      IF EXISTS (SELECT 1 FROM public.attendance_records WHERE student_id = v_student_id) THEN
        RAISE EXCEPTION 'Cannot reassign student to professor: account has existing attendance records. Historical attendance records cannot be deleted.';
      END IF;

      DELETE FROM public.students WHERE user_id = p_user_id;
    END IF;

    -- Update profile role to professor
    UPDATE public.profiles
    SET role = 'professor'
    WHERE id = p_user_id;

    -- Upsert professor record
    INSERT INTO public.professors (user_id, department_id)
    VALUES (p_user_id, v_dept_id)
    ON CONFLICT (user_id) DO UPDATE
      SET department_id = EXCLUDED.department_id;

  -- ─── TRANSITION TO STUDENT ────────────────────────────────
  ELSIF p_new_role = 'student' THEN
    -- Resolve and validate class & batch
    IF p_class_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.classes WHERE id = p_class_id) THEN
      RAISE EXCEPTION 'Invalid class id %', p_class_id;
    END IF;

    IF p_batch_id IS NOT NULL THEN
      IF p_class_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.batches WHERE id = p_batch_id AND class_id = p_class_id) THEN
        RAISE EXCEPTION 'Batch id % does not belong to class id %', p_batch_id, p_class_id;
      END IF;
    END IF;

    -- Resolve roll number
    v_roll_no := TRIM(COALESCE(p_roll_no, (SELECT roll_no FROM public.students WHERE user_id = p_user_id), ''));
    IF v_roll_no = '' THEN
      v_roll_no := split_part(v_target_profile.name, ' ', 1);
      IF v_roll_no = '' THEN
        v_roll_no := 'STU-' || SUBSTRING(p_user_id::TEXT FROM 1 FOR 6);
      END IF;
    END IF;

    -- Check roll number collision with another student
    IF EXISTS (SELECT 1 FROM public.students WHERE roll_no = v_roll_no AND user_id != p_user_id) THEN
      RAISE EXCEPTION 'Roll number "%" is already assigned to another student.', v_roll_no;
    END IF;

    -- Clean up professor record if transitioning from professor
    IF v_prof_id IS NOT NULL THEN
      IF EXISTS (
        SELECT 1 FROM public.teaching_assignments ta
        JOIN public.sessions s ON s.teaching_assignment_id = ta.id
        WHERE ta.professor_id = v_prof_id
      ) THEN
        RAISE EXCEPTION 'Cannot reassign professor to student: account has recorded class sessions. Please reassign teaching assignments first.';
      END IF;

      DELETE FROM public.master_timetable_subentries WHERE professor_id = v_prof_id;
      DELETE FROM public.timetable_slots
      WHERE teaching_assignment_id IN (
        SELECT id FROM public.teaching_assignments WHERE professor_id = v_prof_id
      );
      DELETE FROM public.teaching_assignments WHERE professor_id = v_prof_id;
      DELETE FROM public.professors WHERE user_id = p_user_id;
    END IF;

    -- Update profile role to student
    UPDATE public.profiles
    SET role = 'student'
    WHERE id = p_user_id;

    -- Upsert student record
    INSERT INTO public.students (user_id, roll_no, class_id, batch_id)
    VALUES (p_user_id, v_roll_no, p_class_id, p_batch_id)
    ON CONFLICT (user_id) DO UPDATE
      SET roll_no = EXCLUDED.roll_no,
          class_id = EXCLUDED.class_id,
          batch_id = EXCLUDED.batch_id;

  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'user_id', p_user_id,
    'role', p_new_role
  );
END;
$$;


-- ─── 5. HARDEN admin_bulk_assign_students (CROSS-CLASS BATCH CHECK) ───

CREATE OR REPLACE FUNCTION public.admin_bulk_assign_students(
  p_student_ids INT[],
  p_class_id INT,
  p_batch_id INT DEFAULT NULL,
  p_auto_distribute_batches BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_active BOOLEAN;
  v_batch_ids INT[];
  v_num_batches INT;
  v_idx INT;
  v_assigned_batch INT;
  v_student_id INT;
  v_updated_count INT := 0;
BEGIN
  -- 1. Authorization checks: Caller must be an active administrator
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: not authenticated';
  END IF;

  SELECT role, is_active INTO v_caller_role, v_caller_active
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_caller_role IS NULL OR v_caller_role != 'admin' THEN
    RAISE EXCEPTION 'Unauthorized: only an administrator can bulk assign students.';
  END IF;

  IF v_caller_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Unauthorized: caller account is inactive';
  END IF;

  -- 2. Validate input array
  IF p_student_ids IS NULL OR array_length(p_student_ids, 1) IS NULL OR array_length(p_student_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Student ID list cannot be empty.';
  END IF;

  -- 3. Validate target class
  IF p_class_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.classes WHERE id = p_class_id) THEN
    RAISE EXCEPTION 'Invalid target class id %', p_class_id;
  END IF;

  -- 4. Cross-class batch validation: ensure batch strictly belongs to target class
  IF p_batch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.batches WHERE id = p_batch_id AND class_id = p_class_id
  ) THEN
    RAISE EXCEPTION 'Invalid batch id % for target class id %', p_batch_id, p_class_id;
  END IF;

  -- 5. Resolve batches for auto-distribution if requested
  IF p_auto_distribute_batches THEN
    SELECT ARRAY_AGG(id ORDER BY id) INTO v_batch_ids
    FROM public.batches
    WHERE class_id = p_class_id;

    v_num_batches := COALESCE(ARRAY_LENGTH(v_batch_ids, 1), 0);
  END IF;

  -- 6. Bulk update students (verifying profile role is active student)
  v_idx := 0;
  FOREACH v_student_id IN ARRAY p_student_ids
  LOOP
    IF p_auto_distribute_batches AND v_num_batches > 0 THEN
      v_assigned_batch := v_batch_ids[(v_idx % v_num_batches) + 1];
    ELSIF p_batch_id IS NOT NULL THEN
      v_assigned_batch := p_batch_id;
    ELSE
      v_assigned_batch := NULL;
    END IF;

    UPDATE public.students s
    SET class_id = p_class_id,
        batch_id = v_assigned_batch
    FROM public.profiles p
    WHERE s.id = v_student_id
      AND p.id = s.user_id
      AND p.role = 'student'
      AND p.is_active = true;

    IF FOUND THEN
      v_updated_count := v_updated_count + 1;
    END IF;

    v_idx := v_idx + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'class_id', p_class_id,
    'updated_count', v_updated_count
  );
END;
$$;


-- ─── 6. RANGE CHECK CONSTRAINTS ON ATTENDANCE POLICY ──────────

ALTER TABLE public.attendance_policy
  DROP CONSTRAINT IF EXISTS chk_threshold_percent,
  ADD CONSTRAINT chk_threshold_percent CHECK (threshold_percent BETWEEN 1 AND 100);

ALTER TABLE public.attendance_policy
  DROP CONSTRAINT IF EXISTS chk_correction_window_hrs,
  ADD CONSTRAINT chk_correction_window_hrs CHECK (correction_window_hrs BETWEEN 1 AND 720);
