import type { push } from '../en/push';

export const pushHi: Record<keyof typeof push, string> = {
  'push.title': 'पुश अलर्ट',
  'push.switchLabel': 'इस फ़ोन पर पुश अलर्ट',
  'push.status.on': 'चालू है। अभिभावक संदेश, छुट्टी के अनुरोध और स्कूल की सूचनाएँ आपको मिलेंगी।',
  'push.status.off': 'बंद है। अभिभावक संदेश और छुट्टी के अनुरोध तुरंत पाने के लिए चालू करें।',
  'push.status.busy': 'चालू किया जा रहा है…',
  'push.status.denied': 'इस ऐप के लिए बंद है। फ़ोन की सेटिंग में सूचनाएँ अनुमति दें, फिर लौटें।',
  'push.status.unavailable': 'इंस्टॉल किए गए InstiFlow ऐप में ही चलता है। Expo Go या ब्राउज़र में उपलब्ध नहीं।',
  'push.status.setup': 'इस बिल्ड के लिए अभी सेट नहीं है। अपने स्कूल के ऐप एडमिन से पुश सेटअप पूरा करने को कहें।',
  'push.status.failed': 'चालू नहीं हो सका। कनेक्शन जाँचें और फिर कोशिश करें।',
  'push.openSettings': 'फ़ोन की सेटिंग खोलें',
};
