/**
 * @file Limits on login and registration attempts per client IP.
 * Counts are kept in memory, so each server instance counts on its own.
 */
import type { RequestHandler, Response } from "express";
import { MemoryStore, rateLimit, type Options } from "express-rate-limit";
import { sendError } from "./errors.ts";

/** Settings shared by both limiters. */
const shared: Partial<Options> = {
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => sendError(res, 429),
};

/** Login attempts per IP; successful ones are taken back out. */
const loginAttempts = new MemoryStore();

/**
 * Takes a successful login out of the count when Passport redirects home.
 *
 * express-rate-limit's `skipSuccessfulRequests` waits for the response to
 * finish, but browsers often drop a redirect before that (seen in Firefox), so
 * real logins would add up and lock the visitor out.
 *
 * @param req - `rateLimit.key` identifies the client's counter
 * @param res - Its `redirect` is wrapped
 * @param next - Always called
 */
const forgiveSuccess: RequestHandler = (req, res, next) => {
  const redirect = res.redirect;
  res.redirect = ((...args: Parameters<typeof redirect>) => {
    // A failed login redirects back to /users/login instead
    if (String(args[0]) === "/") {
      const { key } = (req as typeof req & { rateLimit: { key: string } })
        .rateLimit;
      loginAttempts.decrement(key);
    }
    redirect.apply(res, args);
  }) as Response["redirect"];
  next();
};

/** Failed logins: 10 per 15 minutes (`LOGIN_RATE_LIMIT`). */
export const loginLimiter: RequestHandler[] = [
  rateLimit({
    ...shared,
    store: loginAttempts,
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.LOGIN_RATE_LIMIT) || 10,
  }),
  forgiveSuccess,
];

/** Registration attempts: 20 per hour (`REGISTER_RATE_LIMIT`). */
export const registerLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.REGISTER_RATE_LIMIT) || 20,
});
