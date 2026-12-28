import type { RawAnalysis } from '../../src/modules/analysis/analysis.schemas';
import {
  finishAnalysis,
  isMismatch,
  isQuoteInText,
} from '../../src/modules/analysis/finishAnalysis';

const text = 'I didn’t like it.  The plot is “deep”, they say. The Acting is superb!';
const notMentioned = { sentiment: 'not_mentioned', quote: '' } as const;

function raw(aspects: Partial<RawAnalysis['aspects']> = {}): RawAnalysis {
  return {
    aspects: {
      acting: notMentioned,
      plot: notMentioned,
      directing: notMentioned,
      cinematography: notMentioned,
      music: notMentioned,
      ...aspects,
    },
    spoiler: { isSpoiler: false, reason: '' },
    overall: 'negative',
  };
}

describe('isQuoteInText', () => {
  it.each([
    ['exact text', 'The Acting is superb!'],
    ['different case', 'the acting is SUPERB'],
    ['different spaces', 'like it. The  plot'],
    ['different apostrophe', "I didn't like it"],
    ['different quotation marks', 'plot is "deep", they say'],
    ['extra punctuation around it', '"The Acting is superb..."'],
    ['single instead of double quotation marks', "The plot is 'deep', they say"],
  ])('accepts %s', (_, quote) => {
    expect(isQuoteInText(quote, text)).toBe(true);
  });

  it.each([
    ['an empty quote', ''],
    ['only punctuation', '...'],
    ['a placeholder', 'not_mentioned'],
    ['invented text', 'The music is superb'],
    ['the start of a word', 'The Act'],
    ['the end of a word', 'cting is superb'],
    ['a single letter from inside a word', 'k'],
    ['two parts joined together', 'I didn’t like it. The Acting is superb!'],
  ])('rejects %s', (_, quote) => {
    expect(isQuoteInText(quote, text)).toBe(false);
  });
});

it('treats the ellipsis character like three dots', () => {
  expect(isQuoteInText('slow... and dull', 'It was slow… and dull.')).toBe(true);
});

describe('isMismatch', () => {
  it.each([
    ['negative', 4, false],
    ['negative', 5, true],
    ['negative', 6, true],
    ['positive', 4, true],
    ['positive', 5, true],
    ['positive', 6, false],
    ['mixed', 1, false],
    ['mixed', 5, false],
    ['mixed', 10, false],
    ['neutral', 1, false],
    ['neutral', 5, false],
    ['neutral', 10, false],
  ] as const)('%s text with a rating of %i: %s', (overall, rating, expected) => {
    expect(isMismatch(overall, rating)).toBe(expected);
  });
});

describe('finishAnalysis', () => {
  it.each(['acting', 'plot', 'directing', 'cinematography', 'music'] as const)(
    'removes only %s when its quote is wrong',
    (aspect) => {
      const good = { sentiment: 'positive', quote: 'The Acting is superb!' } as const;
      const all = { acting: good, plot: good, directing: good, cinematography: good, music: good };
      const input = raw({ ...all, [aspect]: { sentiment: 'positive', quote: 'Invented' } });

      const { aspects } = finishAnalysis(input, text, 3);

      expect(aspects).toEqual({ ...all, [aspect]: notMentioned });
    },
  );

  it('clears a quote on an aspect that is not mentioned', () => {
    const input = raw({ plot: { sentiment: 'not_mentioned', quote: 'I didn’t like it.' } });

    expect(finishAnalysis(input, text, 3).aspects.plot).toEqual(notMentioned);
  });

  it('adds the mismatch and keeps the rest', () => {
    const input = raw();

    expect(finishAnalysis(input, text, 8)).toEqual({ ...input, mismatch: true });
    expect(finishAnalysis(input, text, 2)).toEqual({ ...input, mismatch: false });
  });
});
