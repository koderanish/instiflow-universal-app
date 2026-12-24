import type { students } from '../en/students';

export const studentsHi: Record<keyof typeof students, string> = {
  'students.title': 'विद्यार्थी',
  'students.search': 'विद्यार्थी खोजें',
  'students.searchPlaceholder': 'नाम या प्रवेश संख्या से खोजें',
  'students.loading': 'विद्यार्थी लोड हो रहे हैं…',
  'students.noneTitle': 'कोई विद्यार्थी नहीं मिला',
  'students.noMatch': '"{query}" से मेल खाता कोई परिणाम नहीं। कोई और नाम आज़माएँ।',
  'students.loadMore': 'और लोड करें',
  'students.none': 'आपके स्कूल में अभी कोई विद्यार्थी नामांकित नहीं है।',
  'students.clearFilter': 'फ़िल्टर हटाएँ',
  'students.noAdmission': 'प्रवेश संख्या नहीं',

  'students.profile.title': 'विद्यार्थी',
  'students.profile.loading': 'विद्यार्थी लोड हो रहा है…',
  'students.profile.class': 'कक्षा {id}',
  'students.profile.admission': 'प्रवेश',
  'students.profile.admissionNo': 'प्रवेश संख्या',
  'students.profile.gender': 'लिंग',
  'students.profile.dob': 'जन्म तिथि',
  'students.profile.status': 'स्थिति',
  'students.profile.recentMarks': 'हाल के अंक',
  'students.profile.average': 'औसत',
  'students.profile.noMarks': 'अभी कोई अंक दर्ज नहीं है।',
};
