import type { notifications } from '../en/notifications';

export const notificationsHi: Record<keyof typeof notifications, string> = {
  'notifications.title': 'सूचनाएँ',
  'notifications.loading': 'सूचनाएँ लोड हो रही हैं…',
  'notifications.error': 'सूचनाएँ लोड नहीं हो सकीं। बाद में फिर कोशिश करें।',
  'notifications.empty.title': 'कोई सूचना नहीं',
  'notifications.empty.message': 'आपके स्कूल द्वारा प्रकाशित सूचनाएँ यहाँ दिखेंगी।',
  'notifications.fallbackSource': 'स्कूल की सूचना',
  'notifications.filter.all': 'सभी',
  'notifications.filter.mine': 'मेरे द्वारा भेजे गए',
  'notifications.emptyMine.title': 'आपने अभी तक कोई सूचना नहीं भेजी',
  'notifications.emptyMine.message': '+ Notice से प्रकाशित सूचनाएँ यहाँ दिखेंगी।',
};
