import type { remarks } from '../en/remarks';

export const remarksHi: Record<keyof typeof remarks, string> = {
  'remarks.title': 'टिप्पणियाँ',
  'remarks.add': 'टिप्पणी जोड़ें',
  'remarks.empty': 'अभी कोई टिप्पणी नहीं है। इस विद्यार्थी के बारे में एक नोट जोड़ें।',
  'remarks.kind.positive': 'सकारात्मक',
  'remarks.kind.concern': 'चिंता',
  'remarks.kind.note': 'नोट',
  'remarks.kindLabel': 'प्रकार',
  'remarks.textLabel': 'टिप्पणी',
  'remarks.textPlaceholder': 'अन्य शिक्षकों को क्या पता होना चाहिए?',
  'remarks.counter': '{count} / {max}',
  'remarks.save': 'टिप्पणी सहेजें',
  'remarks.saveFailed': 'टिप्पणी सहेजी नहीं जा सकी। कृपया फिर कोशिश करें।',
  'remarks.delete': 'टिप्पणी हटाएँ',
  'remarks.deleteTitle': 'यह टिप्पणी हटाएँ?',
  'remarks.deleteMessage': 'इसे वापस नहीं किया जा सकता।',
  'remarks.deleteFailed': 'टिप्पणी हटाई नहीं जा सकी। कृपया फिर कोशिश करें।',
  'remarks.by': '{name} द्वारा',
};
