import type { errors } from '../en/errors';

export const errorsHi: Record<keyof typeof errors, string> = {
  'errors.offlineTitle': 'कनेक्शन नहीं है',
  'errors.offlineBody': 'आप ऑफ़लाइन लगते हैं या सर्वर तक पहुँचा नहीं जा सकता। कनेक्शन जाँचें और फिर कोशिश करें।',
  'errors.sessionTitle': 'सत्र समाप्त हो गया',
  'errors.sessionBody': 'आपका सत्र समाप्त हो गया है। कृपया फिर से साइन इन करें।',
  'errors.forbiddenTitle': 'अनुमति नहीं है',
  'errors.forbiddenBody': 'आपके खाते को इसे देखने की अनुमति नहीं है। अगर आपको लगता है कि यह गलती है, तो स्कूल एडमिनिस्ट्रेटर से संपर्क करें।',
  'errors.notClassTeacherTitle': 'उपस्थिति सिर्फ़ क्लास टीचर लगाते हैं',
  'errors.notClassTeacherBody': 'इस कक्षा की उपस्थिति सिर्फ़ उसके क्लास टीचर लगा सकते हैं। अगर यह आप होना चाहिए, तो स्कूल एडमिनिस्ट्रेटर से संपर्क करें।',
  'errors.notFoundTitle': 'नहीं मिला',
  'errors.notFoundBody': 'यह आइटम अब मौजूद नहीं है या आपके लिए उपलब्ध नहीं है।',
  'errors.conflictTitle': 'टकराव',
  'errors.conflictBody': 'इस रिकॉर्ड को किसी और ने बदल दिया है। रीफ़्रेश करें और फिर कोशिश करें।',
  'errors.tooManyTitle': 'बहुत ज़्यादा कोशिशें',
  'errors.tooManyBody': 'आप यह बहुत जल्दी-जल्दी कर रहे हैं। कृपया थोड़ा रुकें और फिर कोशिश करें।',
  'errors.invalidTitle': 'अमान्य अनुरोध',
  'errors.invalidBody': 'दी गई कुछ जानकारी सही नहीं थी। कृपया जाँचें और फिर कोशिश करें।',
  'errors.serverTitle': 'सर्वर में समस्या',
  'errors.serverBody': 'स्कूल सर्वर में अभी समस्या है। कृपया थोड़ी देर में फिर कोशिश करें।',
  'errors.genericTitle': 'कुछ गड़बड़ हो गई',
  'errors.genericBody': 'कोई अनपेक्षित समस्या आई। कृपया फिर कोशिश करें।',
};
