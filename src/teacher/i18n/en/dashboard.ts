/** Today (home) screen. Key prefix: `dashboard.` */
export const dashboard = {
  'dashboard.greeting.morning': 'Good morning',
  'dashboard.greeting.afternoon': 'Good afternoon',
  'dashboard.greeting.evening': 'Good evening',
  'dashboard.date': '{weekday}, {day} {month}',
  'dashboard.notifications': 'Notifications',

  'dashboard.upNext.title': 'Up next',
  'dashboard.timeline.done': 'Done',
  'dashboard.upNext.now': 'Now',
  'dashboard.upNext.inMinutes': 'In {minutes} min',
  'dashboard.upNext.room': 'Room {room}',
  'dashboard.takeAttendance': 'Take attendance',
  'dashboard.attendanceDone': 'Attendance done ✓',
  'dashboard.allDone.title': 'All done for today',
  'dashboard.allDone.message': 'No more classes today. Nice work.',
  'dashboard.noClasses.title': 'No classes today',
  'dashboard.noClasses.message': 'Nothing in your timetable for today. If you expected classes, ask your school admin to assign them to you.',

  'dashboard.timeline.title': "Today's classes",
  'dashboard.timeline.count_one': '{count} class',
  'dashboard.timeline.count_other': '{count} classes',
  'dashboard.timeline.error': 'Could not load your timetable. Pull down to try again.',

  'dashboard.todo.title': 'To do',
  'dashboard.todo.seeAll': 'See all',
  'dashboard.todo.attendance': 'Take attendance',
  'dashboard.todo.review': 'Review marks',
  'dashboard.todo.empty': 'Nothing pending. You are all caught up.',

  'dashboard.action.attendance': 'Attendance',
  'dashboard.action.marks': 'Marks',
  'dashboard.action.homework': 'Homework',
  'dashboard.action.message': 'Message',
} as const;
