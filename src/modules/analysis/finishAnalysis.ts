import type { Analysis, AspectResult, RawAnalysis } from './analysis.schemas';

/** The part that code computes in the same way for every analyzer. */
export function finishAnalysis(raw: RawAnalysis, text: string, rating: number): Analysis {
  const { acting, plot, directing, cinematography, music } = raw.aspects;
  return {
    ...raw,
    aspects: {
      acting: checkQuote(acting, text),
      plot: checkQuote(plot, text),
      directing: checkQuote(directing, text),
      cinematography: checkQuote(cinematography, text),
      music: checkQuote(music, text),
    },
    mismatch: isMismatch(raw.overall, rating),
  };
}

/** No claim without evidence: an aspect whose quote is not in the review becomes `not_mentioned`. */
function checkQuote(aspect: AspectResult, text: string): AspectResult {
  if (aspect.sentiment !== 'not_mentioned' && isQuoteInText(aspect.quote, text)) return aspect;
  return { sentiment: 'not_mentioned', quote: '' };
}

export function isQuoteInText(quote: string, text: string): boolean {
  const wanted = normalize(quote);
  if (wanted === '') return false;
  // Whole words only: "act" is not evidence in "actor".
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(normalize(text));
}

/** Ignores case, spaces, the style of quotation marks, and punctuation at the ends. */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‘’“”"]/g, "'")
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** On the 1-10 scale a 5 fits neither a clearly positive nor a clearly negative text. */
export function isMismatch(overall: RawAnalysis['overall'], rating: number): boolean {
  return (overall === 'negative' && rating >= 5) || (overall === 'positive' && rating <= 5);
}
