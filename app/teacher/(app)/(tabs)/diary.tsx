import ClassLogScreen from '../class-log/index';

/** Diary tab: the timetable-driven daily class log. The old classes list is
 * gone; the class hub stays reachable (hidden) from the Today timeline. */
export default function DiaryTab() {
  return <ClassLogScreen showBack={false} />;
}
