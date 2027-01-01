/**
 * Analyzes the reviews in data/movies.json that have no analysis yet, and saves the results there.
 * Run: npm run analyze-data   (Ollama has to be running)
 */
import dotenv from 'dotenv';
import { OllamaClient } from '../src/core/llm/OllamaClient';
import { analyzers } from '../src/modules/analysis/analyzers';
import { checkQuotes } from '../src/modules/analysis/finishAnalysis';
import { readData, writeData } from './data';

async function main() {
  dotenv.config({ quiet: true });
  const analyzer = analyzers['llm-improved'](
    new OllamaClient(process.env.OLLAMA_URL, process.env.OLLAMA_MODEL),
  );
  const movies = readData();
  for (const { title, reviews } of movies) {
    for (const review of reviews.filter(({ analysis }) => !analysis)) {
      try {
        review.analysis = checkQuotes(await analyzer.analyze(review.text), review.text);
      } catch (err) {
        console.error(`No analysis for the review of ${title} by ${review.user}:`, err);
        process.exitCode = 1; // run again to try only the missing ones
      }
    }
    writeData(movies); // after every movie, so that a stopped run can go on from here
    console.log(title);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
