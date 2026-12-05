import type { ErrorRequestHandler } from 'express';
import { ValidationError, type ApiErrorBody } from '@site-studio/shared';
import { HttpError } from '../lib/errors';
import type { Log } from '../lib/logger';

/** Turns any thrown error into a JSON error response the client can show. */
export function errorHandler(log: Log): ErrorRequestHandler {
  return (error, _req, res, _next) => {
    const { status, body } = toResponse(error);
    if (status === 500) log('unhandled error', error);
    res.status(status).json(body);
  };
}

function toResponse(error: unknown): { status: number; body: ApiErrorBody } {
  if (error instanceof HttpError) {
    return { status: error.status, body: { error: error.message, code: error.code } };
  }
  // The change broke the page schema.
  if (error instanceof ValidationError) {
    return { status: 422, body: { error: error.message, code: 'validation' } };
  }
  // express.json() couldn't parse the body.
  if (error instanceof SyntaxError && 'body' in error) {
    return { status: 400, body: { error: 'Request body is not valid JSON', code: 'bad_request' } };
  }
  return { status: 500, body: { error: 'Something went wrong on our side.', code: 'internal' } };
}
