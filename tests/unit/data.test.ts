import { readData } from '../../data/data';
import { isQuoteInText } from '../../src/modules/analysis/finishAnalysis';
import { ASPECTS } from '../../src/modules/analysis/analysis.schemas';

const movies = readData();
const reviews = movies.flatMap((movie) => movie.reviews);
const words = (text = '') => text.split(/\s+/).length;

describe('data/movies.json', () => {
  it('has the amounts that the assignment asks for', () => {
    expect(movies.length).toBeGreaterThanOrEqual(50);
    expect(reviews.length).toBeGreaterThanOrEqual(500);
    const long = movies.filter(({ description }) => words(description) >= 800);
    expect(long.length).toBeGreaterThanOrEqual(10);
  });

  it('has every movie once', () => {
    const keys = movies.map(({ title, releaseYear }) => `${title.toLowerCase()} ${releaseYear}`);
    expect(new Set(keys).size).toBe(movies.length);
  });

  it('has one review at most per user for each movie', () => {
    for (const { title, reviews } of movies) {
      expect(new Set(reviews.map(({ user }) => user)).size, title).toBe(reviews.length);
    }
  });

  it('has different texts, each with its own date in the past', () => {
    expect(new Set(reviews.map(({ text }) => text)).size).toBe(reviews.length);
    expect(new Set(reviews.map(({ createdAt }) => createdAt)).size).toBe(reviews.length);
    for (const { createdAt } of reviews) expect(Date.parse(createdAt)).toBeLessThan(Date.now());
  });

  it('has an analysis for every review, with quotes from its text', () => {
    for (const { text, analysis } of reviews) {
      expect(analysis, text).toBeDefined();
      for (const aspect of ASPECTS) {
        const { sentiment, quote } = analysis!.aspects[aspect];
        // If this fails, the text was changed: delete its analysis and run `npm run analyze-data`
        if (sentiment !== 'not_mentioned') expect(isQuoteInText(quote, text), text).toBe(true);
      }
    }
  });
});
