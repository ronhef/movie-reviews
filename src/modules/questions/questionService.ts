import { AppError } from '../../core/errors/AppError';
import type { LlmClient } from '../../core/llm/LlmClient';
import type { MovieRepository } from '../movies/movie.service';
import { Generator, type Source } from './generator';
import type { Retriever } from './retriever';
import { isHebrew, toEnglish, toHebrew } from './translator';

const NO_INFORMATION = {
  english: 'There is not enough information to answer this question.',
  hebrew: 'אין מספיק מידע כדי לענות על השאלה.',
};

export interface QuestionAnswer {
  hasAnswer: boolean;
  answer: string;
  sources: Source[];
}

export class QuestionService {
  private readonly generator: Generator;

  constructor(
    private readonly movies: MovieRepository,
    private readonly retriever: Retriever,
    private readonly llm: LlmClient,
  ) {
    this.generator = new Generator(llm);
  }

  /** The search and the answer are in English, like the data. Only the user sees Hebrew. */
  async ask(question: string): Promise<QuestionAnswer> {
    const hebrew = isHebrew(question);
    const english = hebrew
      ? await orUnavailable(toEnglish(this.llm, question, await this.movies.allTitles()))
      : question;

    const passages = await this.retriever.search(english);
    // Nothing was found, so there is nothing to base an answer on
    const found =
      passages?.length === 0 ? null : await orUnavailable(this.generator.answer(english, passages));
    if (!found) {
      const answer = hebrew ? NO_INFORMATION.hebrew : NO_INFORMATION.english;
      return { hasAnswer: false, answer, sources: [] };
    }

    const answer = hebrew ? await orUnavailable(toHebrew(this.llm, found.answer)) : found.answer;
    return { hasAnswer: true, answer, sources: found.sources };
  }
}

/** The user did nothing wrong and can try again later, so a failure of the model is not a 500. */
async function orUnavailable<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (err) {
    console.error('The model could not answer a question:', err);
    throw AppError.unavailable('The language model is not available, please try again later');
  }
}
