import type {
  AttendanceMonth,
  BusDetails,
  DiaryDay,
  DiaryMonth,
  ChildProfile,
  ExamsData,
  FeesData,
  HomeworkData,
  InvoiceDetail,
  LeaveData,
  LeaveInput,
  LeaveNote,
  ResultsData,
  SchoolContact,
  TimetableSlot,
  Notice,
  ParentDashboard,
  TodayData,
} from '@parent/types/parent';
import type { RegisterPayload } from '@parent/notifications/rules';
import type { ApiClient } from '../client';

export function createParentService(client: ApiClient) {
  const child = (id: number) => `/parent/children/${id}`;
  return {
    dashboard: () => client.get<ParentDashboard>('/parent/dashboard'),
    today: (id: number) => client.get<TodayData>(`${child(id)}/today`),
    attendance: (id: number, month?: string) =>
      client.get<AttendanceMonth>(`${child(id)}/attendance`, { month }),
    bus: (id: number) => client.get<BusDetails>(`${child(id)}/bus`),
    busAlerts: (id: number) => client.get<unknown>(`${child(id)}/bus-alerts`),
    busLocation: (id: number) => client.get<unknown>(`${child(id)}/bus-location`),
    fees: (id: number) => client.get<FeesData>(`${child(id)}/fees`),
    notices: (id: number, limit = 20) => client.get<Notice[]>(`${child(id)}/notices`, { limit }),
    notice: (id: number, noticeId: number) => client.get<Notice>(`${child(id)}/notices/${noticeId}`),
    diary: (id: number, date?: string) => client.get<DiaryDay>(`${child(id)}/diary`, { date }),
    diaryMonth: (id: number, month: string) => client.get<DiaryMonth>(`${child(id)}/diary/month`, { month }),
    timetable: (id: number) => client.get<TimetableSlot[]>(`${child(id)}/timetable`),
    exams: (id: number) => client.get<ExamsData>(`${child(id)}/exams`),
    results: (id: number) => client.get<ResultsData>(`${child(id)}/results`),
    homework: (id: number, all = false) =>
      client.get<HomeworkData>(`${child(id)}/homework`, all ? { all: 'true' } : undefined),
    leave: (id: number) => client.get<LeaveData>(`${child(id)}/leave`),
    applyLeave: (id: number, input: LeaveInput) => client.post<LeaveNote>(`${child(id)}/leave`, input),
    cancelLeave: (id: number, leaveId: number) =>
      client.delete<{ cancelled: boolean; id: number }>(`${child(id)}/leave/${leaveId}`),
    invoice: (id: number, invoiceId: number) => client.get<InvoiceDetail>(`${child(id)}/invoices/${invoiceId}`),
    profile: (id: number) => client.get<ChildProfile>(`${child(id)}/profile`),
    events: (studentId?: number) => client.get<unknown>('/parent/events', { studentId }),
    school: () => client.get<SchoolContact>('/parent/school'),
    registerPushToken: (body: RegisterPayload) => client.post<{ registered: boolean }>('/parent/push-token', body),
    removePushToken: (token: string) =>
      client.delete<{ removed: boolean }>('/parent/push-token', { query: { token }, body: { token } }),
  };
}
