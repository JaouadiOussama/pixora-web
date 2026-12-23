import { bioRule, cleanText, countCharacters, displayNameRule, textProblem } from './user-text';

const family = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';

const england = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}';

describe('user text (ADR-0029)', () => {
  it.each([
    ['Sara', displayNameRule, 'Sara', 4],
    ['  Sara\u00A0', displayNameRule, 'Sara', 4],
    ['\u00E9', displayNameRule, '\u00E9', 1],
    ['e\u0301', displayNameRule, 'e\u0301', 1],
    ['\u{1F44D}\u{1F3FD}', displayNameRule, '\u{1F44D}\u{1F3FD}', 1],
    [family, displayNameRule, family, 1],
    ['\u{1F1EB}\u{1F1F7}', displayNameRule, '\u{1F1EB}\u{1F1F7}', 1],
    ['1\uFE0F\u20E3', displayNameRule, '1\uFE0F\u20E3', 1],
    [england, displayNameRule, england, 1],
    ['\u0915\u094D\u0937\u093F', displayNameRule, '\u0915\u094D\u0937\u093F', 1],
    ['a\r\nb', bioRule, 'a\nb', 3],
    ['a\rb', bioRule, 'a\nb', 3],
    [' \n ', bioRule, '', 0],
  ])('cleans and counts %j', (typed, rule, sent, characters) => {
    const cleaned = cleanText(typed, rule);

    expect(cleaned).toBe(sent);
    expect(countCharacters(cleaned)).toBe(characters);
    expect(textProblem(cleaned, rule)).toBeUndefined();
  });

  it.each([
    ['a\nb', displayNameRule],
    ['Sara\u202E', displayNameRule],
    ['Sara\u202E', bioRule],
    ['a\u0000', displayNameRule],
    ['a\u0000', bioRule],
    ['a\tb', bioRule],
    ['a\u2028b', bioRule],
    ['a\u2066b', bioRule],
    ['a\uD800b', displayNameRule],
    ['\uD800\n\uDC00', bioRule],
  ])('refuses the characters of %j', (text, rule) => {
    expect(textProblem(text, rule)).toBe('INVALID_CHARACTERS');
  });

  it.each([
    ['50 emoji', family.repeat(50), displayNameRule, undefined],
    ['51 emoji', family.repeat(51), displayNameRule, 'TOO_LONG'],
    ['one character of 500 code points', 'a' + '\u0301'.repeat(499), displayNameRule, undefined],
    ['one character of 601 code points', 'a' + '\u0301'.repeat(600), displayNameRule, 'TOO_LONG'],
    ['150 characters', 'a'.repeat(150), bioRule, undefined],
    ['151 characters', 'a'.repeat(151), bioRule, 'TOO_LONG'],
  ])('limits the length: %s', (_case, text, rule, problem) => {
    expect(textProblem(text, rule)).toBe(problem);
  });
});
