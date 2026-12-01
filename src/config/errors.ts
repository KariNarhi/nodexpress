/** @file Error pages, the 404 catch-all and the final error handler. */
import type { ErrorRequestHandler, RequestHandler, Response } from "express";

/** Text shown for each status. Details of an error are never sent. */
const MESSAGES: Record<number, string> = {
  400: "The request could not be understood.",
  403: "You are not allowed to do that.",
  404: "The page you were looking for does not exist.",
  413: "That was too much data.",
  429: "Too many attempts. Please try again later.",
  500: "Something went wrong on our side.",
};

/**
 * Renders `views/error.ejs`. The view needs nothing from `res.locals`, so it
 * works even when a request failed before the session was loaded.
 *
 * @param res - Response to answer
 * @param status - HTTP status code
 */
export function sendError(res: Response, status: number): void {
  res.status(status).render("error", {
    status: status,
    message: MESSAGES[status] ?? MESSAGES[status < 500 ? 400 : 500],
  });
}

/** Reached when no route matched. */
export const notFound: RequestHandler = (req, res) => {
  sendError(res, 404);
};

/**
 * Express's error handler (recognised by its four parameters). Gets thrown
 * errors and rejected promises from every route.
 *
 * @param err - What was thrown; body parsers set `status` on it
 * @param req - Scripts (`xhr`) get a bare status
 * @param res - Answered with an error page
 * @param next - Used if the response has already started
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  const status = err.status >= 400 && err.status < 600 ? err.status : 500;
  // Client mistakes are expected; server errors are logged with their stack
  if (status >= 500) console.error(err);
  if (res.headersSent) return next(err);
  if (req.xhr) {
    res.sendStatus(status);
    return;
  }
  sendError(res, status);
};
