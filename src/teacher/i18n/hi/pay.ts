import type { pay } from '../en/pay';

export const payHi: Record<keyof typeof pay, string> = {
  'pay.title': 'मेरी सैलरी',
  'pay.subtitle': 'स्कूल से आपकी सैलरी पर्चियाँ',
  'pay.empty': 'अभी कोई सैलरी पर्ची नहीं',
  'pay.emptyHint': 'स्कूल आपके लिए पेरोल बनाएगा तो पर्ची यहाँ दिखेगी।',
  'pay.paid': 'भुगतान हो गया',
  'pay.unpaid': 'अभी बाकी है',
  'pay.share': 'पर्ची साझा करें',
  'pay.shareTitle': 'सैलरी पर्ची',
  'pay.breakdown': 'विवरण',
  'pay.noBreakdown': 'इस स्लिप का विवरण नहीं है।',
  'pay.workSummary': '{total} में से {paid} दिन उपस्थित',
} as const;
