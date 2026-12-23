const DIGIT_ZEROES = [0x0030, 0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];

export function toAsciiDigits(text: string): string {
  return Array.from(text, (character) => {
    const code = character.codePointAt(0)!;
    const zero = DIGIT_ZEROES.find((candidate) => code >= candidate && code <= candidate + 9);
    return zero === undefined ? character : String(code - zero);
  }).join('');
}
