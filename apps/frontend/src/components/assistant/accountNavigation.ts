/** Detects requests that need a saved citizen profile or a secure account step. */
export function secureAccountRouteFor(message: string): '/login' | '/signup' | null {
  const lower = message.toLocaleLowerCase();
  const asksAccount = /\b(?:log\s?in|sign\s?in|login|register|create an account|create account|my eligibility|am i eligible|do i qualify|check my eligibility|eligible for me|my profile|personalized)\b/i.test(lower) ||
    /எனது தகுதி|என் தகுதி|எனக்குத் தகுதியா|உள்நுழை|கணக்கு உருவாக்க|ನನ್ನ ಅರ್ಹತೆ|ನನಗೆ ಅರ್ಹತೆ|ಲಾಗಿನ್|ನೋಂದಣಿ|मेरी पात्रता|क्या मैं पात्र|लॉग.?इन|साइन.?इन|खाता बनाइए|મારી પાત્રતા|લૉગ.?ઇન|உள்நுழைக/i.test(message);
  if (!asksAccount) return null;
  return /\b(?:register|create an account|create account|sign up)\b|கணக்கு உருவாக்க|ನೋಂದಣಿ|खाता बनाइए/i.test(message)
    ? '/signup'
    : '/login';
}
