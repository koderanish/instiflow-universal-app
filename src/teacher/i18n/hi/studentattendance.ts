import type { studentattendance } from '../en/studentattendance';

export const studentattendanceHi: Record<keyof typeof studentattendance, string> = {
  'attsummary.title': 'उपस्थिति',
  'attsummary.subtitle': 'पिछले {days} दिन',
  'attsummary.ring': 'उपस्थिति {percent}',
  'attsummary.present': 'उपस्थित',
  'attsummary.absent': 'अनुपस्थित',
  'attsummary.late': 'देर से',
  'attsummary.recent': 'पिछले 10 दिन',
  'attsummary.day': '{date}: {status}',
  'attsummary.none': 'अभी कोई उपस्थिति दर्ज नहीं है।',
  'attsummary.loadFailed': 'उपस्थिति लोड नहीं हो सकी।',
};
