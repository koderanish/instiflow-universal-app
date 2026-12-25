import { SelfAttendanceView } from '@staff/components/self-attendance-view';
import { ThemeProvider as StaffThemeProvider } from '@staff/theme';

/** Teacher inherits Base Staff Gate QR check-in/out and personal monthly attendance history. */
export default function TeacherSelfAttendanceScreen() {
  return (
    <StaffThemeProvider>
      <SelfAttendanceView showBackButton />
    </StaffThemeProvider>
  );
}
