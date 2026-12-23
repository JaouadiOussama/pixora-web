/**
 * How the text a user types is cleaned, checked and counted (hub ADR-0029). The service does the
 * same, and its answer wins.
 */
export type TextProblem = 'TOO_LONG' | 'INVALID_CHARACTERS';

export interface TextRule {
  /** In grapheme clusters: what a person sees as one character. */
  readonly limit: number;
  readonly multiline: boolean;
}

export const displayNameRule: TextRule = { limit: 50, multiline: false };
export const bioRule: TextRule = { limit: 150, multiline: true };

const whiteSpace = /^\p{White_Space}$/u;
// Control characters, unpaired surrogates, line and paragraph separators, bidi controls.
const rejected = /[\p{Cc}\p{Cs}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;
const rejectedMultiline = /(?!\n)[\p{Cc}\p{Cs}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The text as it is sent: `\n` line breaks, no white space at either end. */
export function cleanText(text: string, rule: TextRule): string {
  const lines = rule.multiline ? text.replace(/\r\n?/g, '\n') : text;
  // Not `trim()`, which has its own idea of white space. All of `White_Space` is one code unit.
  let start = 0;
  let end = lines.length;
  while (start < end && whiteSpace.test(lines.charAt(start))) {
    start++;
  }
  while (end > start && whiteSpace.test(lines.charAt(end - 1))) {
    end--;
  }
  return lines.slice(start, end);
}

export function countCharacters(text: string): number {
  return Array.from(graphemes.segment(text)).length;
}

/** What is wrong with an already cleaned text, if anything. */
export function textProblem(text: string, rule: TextRule): TextProblem | undefined {
  if ((rule.multiline ? rejectedMultiline : rejected).test(text)) {
    return 'INVALID_CHARACTERS';
  }
  // The second limit bounds storage: one grapheme cluster can hold any number of accents.
  const tooLong = countCharacters(text) > rule.limit || Array.from(text).length > rule.limit * 10;
  return tooLong ? 'TOO_LONG' : undefined;
}
