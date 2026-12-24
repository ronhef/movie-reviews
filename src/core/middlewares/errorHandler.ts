import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { AppError } from '../errors/AppError';

/** Turns any thrown error into a consistent JSON shape: { error: { message, details? } } */
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  // The response already started, so its status can't change: let Express close the connection.
  if (res.headersSent) return next(err);

  const send = (status: number, message: string, details?: unknown) =>
    res.status(status).json({ error: { message, details } });

  if (err instanceof AppError) return send(err.statusCode, err.message, err.details);

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    return send(400, 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) return send(400, `Invalid ${err.path}`);

  if (err?.code === 11000) {
    return send(409, 'Duplicate value', { fields: Object.keys(err.keyValue ?? {}) });
  }

  // Malformed JSON body (thrown by express.json())
  if (err?.type === 'entity.parse.failed') return send(400, 'Malformed JSON body');
  // Body over the express.json() size limit
  if (err?.type === 'entity.too.large') return send(413, 'Request body too large');
  // Other bad requests rejected by Express itself (broken URL encoding, unsupported charset...)
  if (err?.status >= 400 && err?.status < 500) return send(err.status, err.message);

  if (process.env.NODE_ENV !== 'test') console.error(err);
  return send(500, 'Internal server error');
};

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { message: `Route ${req.method} ${req.path} not found` } });
};
