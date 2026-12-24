import { AppError } from './AppError';

/**
 * Gives a unique index error a clear message. Relying on the index, rather than only checking
 * first, also catches two identical requests that arrive together.
 */
export async function rejectDuplicate<R>(save: Promise<R>, message: string): Promise<R> {
  try {
    return await save;
  } catch (err) {
    if ((err as { code?: unknown }).code === 11000) throw AppError.conflict(message);
    throw err;
  }
}
