import type { Aspect, AspectResult, RawAnalysis } from './analysis.schemas';
import type { ReviewAnalyzer } from './analyzer';

const ASPECT_WORDS: Record<Aspect, string[]> = {
  acting: ['acting', 'actor', 'actors', 'actress', 'cast', 'performance', 'performances'],
  plot: ['plot', 'story', 'storyline', 'script', 'writing', 'ending'],
  directing: ['directing', 'direction', 'director', 'directed'],
  cinematography: ['cinematography', 'camera', 'visuals', 'visually', 'shots'],
  music: ['music', 'soundtrack', 'songs'],
};

// prettier-ignore
const POSITIVE_WORDS = [
  'amazing', 'beautiful', 'beautifully', 'best', 'brilliant', 'enjoyed', 'excellent', 'fantastic',
  'good', 'great', 'gripping', 'love', 'loved', 'masterpiece', 'perfect', 'stunning', 'superb',
  'wonderful',
];

// prettier-ignore
const NEGATIVE_WORDS = [
  'annoying', 'awful', 'bad', 'boring', 'confusing', 'disappointing', 'dull', 'hated', 'horrible',
  'mess', 'poor', 'predictable', 'slow', 'terrible', 'waste', 'weak', 'wooden', 'worst',
];

const SPOILER_PHRASES = ['turns out', 'in the end', 'at the end', 'is the killer', 'plot twist is'];

/**
 * Version A: keywords only, no model. It is the baseline the other versions are compared with.
 * Known limits: it does not understand negation ("not good") or irony.
 */
export class RulesAnalyzer implements ReviewAnalyzer {
  async analyze(text: string): Promise<RawAnalysis> {
    const parts = splitText(text);
    return {
      aspects: {
        acting: findAspect('acting', parts),
        plot: findAspect('plot', parts),
        directing: findAspect('directing', parts),
        cinematography: findAspect('cinematography', parts),
        music: findAspect('music', parts),
      },
      spoiler: findSpoiler(text),
      overall: sentimentOf(text) ?? 'neutral',
    };
  }
}

/** Sentences, also split before "but" and "however", because the opinion often changes there. */
function splitText(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+|,?\s+(?=(?:but|however)\b)/i);
}

/** Looks at the parts that name the aspect and also hold an opinion. The first one is the quote. */
function findAspect(aspect: Aspect, parts: string[]): AspectResult {
  const matching = parts.filter((part) => hasWord(part, ASPECT_WORDS[aspect]) && sentimentOf(part));
  const sentiment = sentimentOf(matching.join(' '));
  return sentiment ? { sentiment, quote: matching[0] } : { sentiment: 'not_mentioned', quote: '' };
}

function sentimentOf(text: string): 'positive' | 'negative' | 'mixed' | undefined {
  const positive = hasWord(text, POSITIVE_WORDS);
  const negative = hasWord(text, NEGATIVE_WORDS);
  if (positive && negative) return 'mixed';
  if (positive) return 'positive';
  if (negative) return 'negative';
  return undefined;
}

function findSpoiler(text: string): RawAnalysis['spoiler'] {
  // Whole words only ("returns out" is not "turns out"), also across a line break.
  const phrase = SPOILER_PHRASES.find((candidate) =>
    new RegExp(`\\b${candidate.replaceAll(' ', '\\s+')}\\b`, 'i').test(text),
  );
  return phrase
    ? { isSpoiler: true, reason: `The review contains the phrase "${phrase}".` }
    : { isSpoiler: false, reason: '' };
}

/** Whole words only, so that "bad" is not found in "badge". */
function hasWord(text: string, words: string[]): boolean {
  const found: string[] = text.toLowerCase().match(/[a-z]+/g) ?? [];
  return found.some((word) => words.includes(word));
}
