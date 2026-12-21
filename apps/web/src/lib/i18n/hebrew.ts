/**
 * A Hebrew prefix letter (ב, ל, מ, ו, ש) joined to a word: straight onto Hebrew ("בליסבון"),
 * with a maqaf before anything else ("ב-Lisbon", "ו-Ben", "ב-2027").
 */
export const prefixed = (letter: string, word = '') =>
  /^[\u0590-\u05FF]/.test(word) ? `${letter}${word}` : `${letter}-${word}`;
