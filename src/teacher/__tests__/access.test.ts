import {
  canAddStudentAsClassTeacher,
  canUseTeacherFeature,
  teacherFeatureForSegments,
  teacherFeaturesOf,
} from '../access';

const teacher = (extra: Record<string, unknown> = {}) => ({
  roles: ['teacher'],
  effective_permissions: [
    'students.view',
    'academics.view',
    'attendance.edit',
    'communication.view',
    'timetable.view',
    'leave.approve',
  ],
  ...extra,
});

describe('teacher access', () => {
  it('opens teaching features from effective permissions', () => {
    const user = teacher();
    for (const feature of ['diary', 'messages', 'schedule', 'students', 'attendance', 'homework', 'marks', 'studentLeave'] as const) {
      expect(canUseTeacherFeature(user, feature)).toBe(true);
    }
  });

  it('opens core features for the backend teacher baseline grants', () => {
    // Backend DEFAULT_SYSTEM_ROLE_PERMISSIONS.teacher legacy keys map to
    // attendance.view/create/edit/manage, students.view, academics.view,
    // exams.view in effective_access.
    const user = {
      roles: ['teacher'],
      effective_access: {
        permissions: ['attendance.view', 'attendance.create', 'attendance.edit', 'attendance.manage', 'students.view', 'academics.view', 'exams.view'],
      },
      effective_permissions: ['attendance.markAttendance', 'attendance.viewAttendance', 'masterData.viewStudentRegistry', 'academics.viewTimetable', 'academics.viewSyllabus', 'academics.viewExams', 'academics.viewResults'],
    };
    for (const feature of ['diary', 'messages', 'notifications', 'schedule', 'students', 'classes', 'attendance', 'homework', 'marks', 'exams', 'syllabus', 'studentLeave', 'myLeave', 'myQr'] as const) {
      expect(canUseTeacherFeature(user, feature)).toBe(true);
    }
    // Notice sending stays opt-in for a baseline teacher.
    expect(canUseTeacherFeature(user, 'noticeSend')).toBe(false);
    expect(canUseTeacherFeature(user, 'scanStaff')).toBe(false);
  });

  it('fails closed with no grants: only self-service remains', () => {
    const user = { roles: ['teacher'], effective_permissions: [] };
    expect(canUseTeacherFeature(user, 'attendance')).toBe(false);
    expect(canUseTeacherFeature(user, 'students')).toBe(false);
    expect(canUseTeacherFeature(user, 'messages')).toBe(false);
    expect(canUseTeacherFeature(user, 'diary')).toBe(false);
    expect(canUseTeacherFeature(user, 'profile')).toBe(true);
    expect(canUseTeacherFeature(user, 'myLeave')).toBe(true);
    expect(canUseTeacherFeature(user, 'myQr')).toBe(true);
  });

  it('fails closed when the permission payload is missing or unknown', () => {
    expect(canUseTeacherFeature({ roles: ['teacher'] }, 'attendance')).toBe(false);
    expect(canUseTeacherFeature({ roles: ['teacher'], effective_permissions: 42 }, 'students')).toBe(false);
    expect(canUseTeacherFeature(null, 'today')).toBe(false);
    expect(canUseTeacherFeature({ roles: ['parent'], effective_permissions: ['students.view'] }, 'students')).toBe(false);
  });

  it('deny wins over allow, including for an admin who is also a teacher', () => {
    const denied = teacher({
      effective_permissions: [
        { key: 'attendance.edit', effect: 'allow' },
        { key: 'attendance.edit', effect: 'deny' },
        { key: 'students.view', effect: 'allow' },
      ],
    });
    expect(canUseTeacherFeature(denied, 'attendance')).toBe(false);
    expect(canUseTeacherFeature(denied, 'students')).toBe(true);

    const adminTeacher = {
      roles: ['admin', 'teacher'],
      effective_permissions: [{ key: 'communication.view', effect: 'deny' }],
    };
    expect(canUseTeacherFeature(adminTeacher, 'messages')).toBe(false);
  });

  it('reads effective_access action keys', () => {
    const user = {
      roles: ['teacher'],
      effective_access: { action_permissions: ['attendance.view'], denied_action_keys: [] },
    };
    expect(canUseTeacherFeature(user, 'attendance')).toBe(true);
    expect(canUseTeacherFeature(user, 'students')).toBe(false);
  });

  it('gates by bought modules when the API lists them', () => {
    const noComms = teacher({ enabled_modules: ['students', 'academics', 'attendance'] });
    expect(canUseTeacherFeature(noComms, 'messages')).toBe(false);
    expect(canUseTeacherFeature(noComms, 'notifications')).toBe(false);
    expect(canUseTeacherFeature(noComms, 'attendance')).toBe(true);
    // No module list: do not hide on guesswork.
    expect(canUseTeacherFeature(teacher(), 'messages')).toBe(true);
  });

  it('never offers finance or staff-management features to a teacher', () => {
    const rich = teacher({
      effective_permissions: ['finance.view', 'finance.collect', 'staff.view', 'staff.manage', 'payroll.view'],
    });
    const features = teacherFeaturesOf(rich);
    expect(features).not.toContain('finance' as never);
    expect(features).not.toContain('staff' as never);
    // Finance/staff grants alone do not open teaching screens.
    expect(canUseTeacherFeature(rich, 'students')).toBe(false);
    expect(canUseTeacherFeature(rich, 'attendance')).toBe(false);
    expect(canUseTeacherFeature(rich, 'scanStaff')).toBe(false);
  });

  it('scan staff needs its exact grant; notice sending needs an edit grant', () => {
    expect(canUseTeacherFeature(teacher(), 'scanStaff')).toBe(false);
    expect(canUseTeacherFeature(teacher({ effective_permissions: ['staff_attendance.scan'] }), 'scanStaff')).toBe(true);
    expect(canUseTeacherFeature(teacher(), 'noticeSend')).toBe(false);
    expect(
      canUseTeacherFeature(teacher({ effective_permissions: ['communication.edit'] }), 'noticeSend'),
    ).toBe(true);
  });

  it('maps routes to their guarding feature', () => {
    expect(teacherFeatureForSegments(['teacher', '(app)', 'attendance'])).toBe('attendance');
    expect(teacherFeatureForSegments(['teacher', '(app)', '(tabs)', 'diary'])).toBe('diary');
    expect(teacherFeatureForSegments(['teacher', '(app)', '(tabs)'])).toBeNull();
    expect(teacherFeatureForSegments(['teacher', '(app)', 'change-password'])).toBeNull();
    expect(teacherFeatureForSegments(['teacher', '(app)', 'communication'])).toBe('noticeSend');
    expect(teacherFeatureForSegments(['teacher', '(app)', 'students', '[id]'])).toBe('students');
  });

  describe('add student as class teacher', () => {
    // Baseline teacher: no masterdata.managestudents grant.
    const baseline = {
      roles: ['teacher'],
      effective_access: {
        permissions: ['attendance.view', 'attendance.edit', 'students.view', 'academics.view'],
      },
      effective_permissions: ['masterData.viewStudentRegistry', 'academics.viewTimetable'],
    };

    it('shows for her class-teacher section without the manage grant', () => {
      expect(canUseTeacherFeature(baseline, 'addStudent')).toBe(false);
      expect(canAddStudentAsClassTeacher(baseline, true)).toBe(true);
    });

    it('never shows for a subject-only section', () => {
      expect(canAddStudentAsClassTeacher(baseline, false)).toBe(false);
      const manager = teacher({ effective_permissions: ['masterdata.managestudents'] });
      expect(canAddStudentAsClassTeacher(manager, false)).toBe(false);
      expect(canAddStudentAsClassTeacher(manager, true)).toBe(true);
    });

    it('explicit deny still wins over class-teacher scope', () => {
      for (const key of ['masterdata.managestudents', 'students.create', 'students.edit', 'students']) {
        const denied = {
          roles: ['teacher'],
          effective_permissions: [
            { key: 'students.view', effect: 'allow' },
            { key, effect: 'deny' },
          ],
        };
        expect(canAddStudentAsClassTeacher(denied, true)).toBe(false);
      }
      const deniedAccess = {
        roles: ['teacher'],
        effective_access: {
          permissions: ['students.view'],
          denied_action_keys: ['students.edit'],
        },
      };
      expect(canAddStudentAsClassTeacher(deniedAccess, true)).toBe(false);
    });

    it('fails closed for non-teachers and a switched-off students module', () => {
      expect(canAddStudentAsClassTeacher(null, true)).toBe(false);
      expect(canAddStudentAsClassTeacher({ roles: ['parent'] }, true)).toBe(false);
      expect(
        canAddStudentAsClassTeacher({ ...baseline, enabled_modules: ['academics'] }, true),
      ).toBe(false);
      expect(
        canAddStudentAsClassTeacher({ ...baseline, enabled_modules: ['students'] }, true),
      ).toBe(true);
      // Live backend plan modules name the registry people.students —
      // this exact list hid Add Student in teacher-stable-7.
      expect(
        canAddStudentAsClassTeacher(
          {
            ...baseline,
            effective_access: {
              ...baseline.effective_access,
              enabled_modules: ['overview', 'academics', 'people', 'people.students', 'people.staff'],
            },
          },
          true,
        ),
      ).toBe(true);
    });
  });
});
