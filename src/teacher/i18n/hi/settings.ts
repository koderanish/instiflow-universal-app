import type { settings } from '../en/settings';

export const settingsHi: Record<keyof typeof settings, string> = {
  'settings.title': 'सेटिंग्स',
  'settings.notifications': 'सूचनाएँ',
  'settings.gateCheckIn': 'उपस्थिति QR स्कैन करें',
  'settings.myPay': 'मेरी सैलरी',
  'settings.help': 'सहायता',
  'settings.logout': 'लॉग आउट',
  'settings.loggingOut': 'साइन आउट हो रहा है…',
  'settings.logoutConfirm': 'क्या आप सच में InstiFlow Teacher से साइन आउट करना चाहते हैं?',
  'settings.footer': 'InstiFlow Teacher v{version} · {env}',
  'settings.appearance.title': 'दिखावट',
  'settings.appearance.system': 'सिस्टम',
  'settings.appearance.light': 'लाइट',
  'settings.appearance.dark': 'डार्क',
  'settings.appearance.hint': 'सिस्टम आपके फ़ोन के अनुसार चलता है। आपकी पसंद इसी फ़ोन में सेव रहती है।',
  'settings.language.title': 'भाषा',
  'settings.language.phone': 'फ़ोन की सेटिंग',
  'settings.language.hint': 'चुनते ही पूरा ऐप बदल जाता है। स्कूल द्वारा लिखे नाम और संदेश वैसे ही रहते हैं जैसे स्कूल ने लिखे।',
};
