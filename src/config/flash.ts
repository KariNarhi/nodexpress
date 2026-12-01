/**
 * @file Flash messages: kept in the session until they are read once.
 *
 * Data flow: `req.flash(type, text)` -> `req.session.flash` -> (redirect) ->
 * `getFlash()` in `views/partials/messages.ejs` -> an alert on the page.
 */
import type { Request, RequestHandler } from "express";

/**
 * Middleware that adds `req.flash()` to the request.
 *
 * @param req - Gets the `flash` method; its session stores the messages
 * @param res - Not used
 * @param next - Always called
 */
const flashMessages: RequestHandler = (req, res, next) => {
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
    req.session.flash = req.session.flash || {};
    (req.session.flash[type] = req.session.flash[type] || []).push(msg);
  }
  req.flash = flash as Request["flash"];
  next();
};

export default flashMessages;
