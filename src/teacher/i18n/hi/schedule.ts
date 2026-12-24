import type { schedule } from '../en/schedule';

export const scheduleHi: Record<keyof typeof schedule, string> = {
  'schedule.title': 'समय-सारणी',
  'schedule.week': 'सप्ताह {week}',
  'schedule.selectDay': '{day} चुनें',
  'schedule.freePeriod': 'खाली पीरियड',
  'schedule.loading': 'समय-सारणी लोड हो रही है…',
  'schedule.error': 'समय-सारणी लोड नहीं हो सकी।',
  'schedule.empty.title': 'अभी कोई समय-सारणी नहीं',
  'schedule.empty.message': 'स्कूल ने इस दिन की समय-सारणी अभी प्रकाशित नहीं की है।',
};
