import { toAsciiDigits } from '../lib/digits';

// Some speech engines combine even space-separated digits into a quantity.
// Spell out only known phone fields so monetary amounts and ages stay intact.
const digitNames: Record<string, string[]> = {
  en: 'zero one two three four five six seven eight nine'.split(' '),
  hi: 'शून्य एक दो तीन चार पाँच छह सात आठ नौ'.split(' '),
  kn: 'ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು'.split(' '),
  ta: 'பூஜ்ஜியம் ஒன்று இரண்டு மூன்று நான்கு ஐந்து ஆறு ஏழு எட்டு ஒன்பது'.split(' '),
  te: 'సున్నా ఒకటి రెండు మూడు నాలుగు ఐదు ఆరు ఏడు ఎనిమిది తొమ్మిది'.split(' '),
  ml: 'പൂജ്യം ഒന്ന് രണ്ട് മൂന്ന് നാല് അഞ്ച് ആറ് ഏഴ് എട്ട് ഒമ്പത്'.split(' '),
  mr: 'शून्य एक दोन तीन चार पाच सहा सात आठ नऊ'.split(' '),
  gu: 'શૂન્ય એક બે ત્રણ ચાર પાંચ છ સાત આઠ નવ'.split(' '),
  bn: 'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয়'.split(' '),
  pa: 'ਸਿਫ਼ਰ ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ'.split(' '),
  ur: 'صفر ایک دو تین چار پانچ چھ سات آٹھ نو'.split(' ')
};

export function spokenPhone(phone: string, language: string): string {
  const names = digitNames[language.split('-')[0]] ?? digitNames.en;
  return Array.from(toAsciiDigits(phone).replace(/\D/g, ''), digit => names[Number(digit)]).join(', ');
}
