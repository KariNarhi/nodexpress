/**
 * @file Cross-Site Request Forgery protection with a per-session token.
 *
 * Data flow: a view calls `csrfToken()`, which stores a random token in the
 * session and prints it into the page. The browser sends it back (hidden form
 * field or header), and this middleware compares the two. Another site cannot
 * read the page, so it cannot know the token.
 */
import crypto from "node:crypto";
import type { RequestHandler } from "express";

/** HTTP methods that must not change data, so they need no token. */
const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

/**
 * Compares two tokens in constant time, so response timing reveals nothing.
 *
 * @param sent - Value received from the client; may be of any type
 * @param expected - Token stored in the session, if one was created
 * @returns `true` only for an identical string
 */
function matches(sent: unknown, expected: string | undefined): boolean {
  if (typeof sent !== "string" || !expected) return false;
  // timingSafeEqual needs equal lengths, which is checked first
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Middleware that offers `res.locals.csrfToken()` to the views and rejects
 * unsafe requests that don't carry the session's token.
 *
 * @param req - Reads `body._csrf` or the `X-CSRF-Token` header
 * @param res - Gets `locals.csrfToken`; answers rejected requests
 * @param next - Called when the request may continue
 */
const csrfProtection: RequestHandler = (req, res, next) => {
  // Created on first use, so only pages that need a token create a session
  res.locals.csrfToken = () => {
    req.session.csrfToken ||= crypto.randomBytes(32).toString("hex");
    return req.session.csrfToken;
  };

  // Reading requests pass straight through
  if (SAFE_METHODS.includes(req.method)) return next();

  // Forms send the field `_csrf`, `fetch` in main.js sends the header
  const sent: unknown = req.body?._csrf || req.get("X-CSRF-Token");
  if (matches(sent, req.session.csrfToken)) return next();

  // Rejected. Scripts get a status code they can show...
  if (req.xhr || req.method !== "POST") {
    res.sendStatus(403);
    return;
  }
  // ...and a form post is sent back to its page with an explanation
  req.flash("danger", "Your form expired, please try again");
  // Leading slashes are collapsed so "//host" can't redirect to another site
  res.redirect(req.originalUrl.replace(/^\/+/, "/"));
};

export default csrfProtection;
