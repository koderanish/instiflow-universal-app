import type { exams } from '../en/exams';

export const examsHi: Record<keyof typeof exams, string> = {
  'exams.title': 'टेस्ट और परीक्षाएँ',
  'exams.subtitle': 'समय-सारणी देखने और अंक दर्ज करने के लिए परीक्षा पर टैप करें',
  'exams.emptyTitle': 'अभी कोई परीक्षा नहीं',
  'exams.emptyMessage': 'आपके स्कूल के लिए अभी कोई परीक्षा या टेस्ट निर्धारित नहीं है।',
  'exams.dateNotSet': 'तारीख तय नहीं',
  'exams.until': '{date} तक',
};
