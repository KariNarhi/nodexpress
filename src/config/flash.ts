/**
 * @file Flash messages: kept in the session until they are read once.
 *
 * Data flow: `req.flash(type, text)` -> `req.session.flash` -> (redirect) ->
 * `getFlash()` in `views/partials/messages.ejs` -> an alert on the page.
 */
import type { Request, RequestHandler, Response } from "express";

/**
 * Middleware that adds `req.flash()` to the request, and makes `res.redirect()`
 * save a queued message first.
 *
 * @param req - Gets the `flash` method; its session stores the messages
 * @param res - Its `redirect` is wrapped
 * @param next - Always called; also gets an error if saving fails
 */
const flashMessages: RequestHandler = (req, res, next) => {
  // Whether this request has added a message
  let queued = false;

  /**
   * With arguments, queues a message. Without, returns all and clears them.
   *
   * @param type - Bootstrap alert colour, such as `success` or `danger`
   * @param msg - Text to show
   * @returns When reading, the messages grouped by type
   */
  function flash(type?: string, msg?: string) {
    // Read: take the messages out of the session so they show only once
    if (type === undefined || msg === undefined) {
      const messages = req.session.flash || {};
      delete req.session.flash;
      return messages;
    }
    // Write: append to the list for this type, creating it if needed
    queued = true;
    req.session.flash = req.session.flash || {};
    (req.session.flash[type] = req.session.flash[type] || []).push(msg);
  }
  req.flash = flash as Request["flash"];

  // express-session sends a redirect's headers before it has finished saving,
  // so the browser could ask for the next page while the message is not yet in
  // the database. Save first, then redirect.
  const redirect = res.redirect;
  res.redirect = ((...args: Parameters<typeof redirect>) => {
    if (!queued) return redirect.apply(res, args);
    // req.session is read now: login and logout replace it
    req.session.save((err) => {
      if (err) return next(err);
      redirect.apply(res, args);
    });
  }) as Response["redirect"];

  next();
};

export default flashMessages;
