import type { attendancehistory } from '../en/attendancehistory';

export const attendancehistoryHi: Record<keyof typeof attendancehistory, string> = {
  'atthistory.title': 'उपस्थिति का इतिहास',
  'atthistory.link': 'उपस्थिति का इतिहास',
  'atthistory.classLabel': 'कक्षा',
  'atthistory.prevMonth': 'पिछला महीना',
  'atthistory.nextMonth': 'अगला महीना',
  'atthistory.loading': 'उपस्थिति का इतिहास लोड हो रहा है',
  'atthistory.emptyTitle': 'इस महीने कोई उपस्थिति नहीं',
  'atthistory.emptyMessage': 'इस महीने इस कक्षा की कोई उपस्थिति दर्ज नहीं हुई।',
  'atthistory.noClassTitle': 'दिखाने के लिए कोई कक्षा नहीं',
  'atthistory.noClassMessage': 'आप जिन कक्षाओं को पढ़ाते हैं वे यहाँ दिखेंगी।',
  'atthistory.present': '{count} उपस्थित',
  'atthistory.absent': '{count} अनुपस्थित',
  'atthistory.late': '{count} देर से',
};
