import type { NextFunction, Request, Response } from 'express';
import { translateError } from './errors.js';
import { localeFromHeader } from './locale.js';

/** JSON replies with an `{ error }` (uploads, the assistant) say it in the request's language. */
export function translateJsonErrors(req: Request, res: Response, next: NextFunction) {
  const locale = localeFromHeader(req.headers['accept-language']);
  if (locale !== 'en') {
    const json = res.json.bind(res);
    res.json = (body?: unknown) =>
      json(
        body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
          ? { ...body, error: translateError(body.error, locale) }
          : body,
      );
  }
  next();
}
