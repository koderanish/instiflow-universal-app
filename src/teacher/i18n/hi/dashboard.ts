import type { dashboard } from '../en/dashboard';

export const dashboardHi: Record<keyof typeof dashboard, string> = {
  'dashboard.greeting.morning': 'सुप्रभात',
  'dashboard.greeting.afternoon': 'नमस्कार',
  'dashboard.greeting.evening': 'शुभ संध्या',
  'dashboard.date': '{weekday}, {day} {month}',
  'dashboard.notifications': 'सूचनाएँ',

  'dashboard.upNext.title': 'अगली कक्षा',
  'dashboard.timeline.done': 'पूर्ण',
  'dashboard.upNext.now': 'अभी',
  'dashboard.upNext.inMinutes': '{minutes} मिनट में',
  'dashboard.upNext.room': 'कमरा {room}',
  'dashboard.takeAttendance': 'उपस्थिति लें',
  'dashboard.attendanceDone': 'उपस्थिति पूर्ण ✓',
  'dashboard.allDone.title': 'आज का काम पूरा',
  'dashboard.allDone.message': 'आज और कोई कक्षा नहीं है। बढ़िया काम।',
  'dashboard.noClasses.title': 'आज कोई कक्षा नहीं',
  'dashboard.noClasses.message': "आज आपके टाइमटेबल में कुछ नहीं है। क्लास होनी चाहिए थी तो स्कूल एडमिन से कहें कि वे आपको क्लास दें।",

  'dashboard.timeline.title': 'आज की कक्षाएँ',
  'dashboard.timeline.count_one': '{count} कक्षा',
  'dashboard.timeline.count_other': '{count} कक्षाएँ',
  'dashboard.timeline.error': 'समय-सारणी लोड नहीं हो सकी। नीचे खींचकर फिर कोशिश करें।',

  'dashboard.todo.title': 'करने हैं',
  'dashboard.todo.seeAll': 'सभी देखें',
  'dashboard.todo.attendance': 'उपस्थिति लें',
  'dashboard.todo.review': 'अंकों की समीक्षा करें',
  'dashboard.todo.empty': 'कुछ भी लंबित नहीं है। सब पूरा हो गया।',

  'dashboard.action.attendance': 'उपस्थिति',
  'dashboard.action.marks': 'अंक',
  'dashboard.action.homework': 'होमवर्क',
  'dashboard.action.message': 'संदेश',
  'dashboard.myClasses': 'मेरी कक्षाएँ',
  'dashboard.myClassesEmpty': 'अभी कोई कक्षा नहीं मिली है। स्कूल एडमिन से कहें।',
  'dashboard.timetable': 'समय सारणी',
  'dashboard.students': 'विद्यार्थी',
};
