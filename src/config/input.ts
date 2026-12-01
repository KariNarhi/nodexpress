/** @file Checks on the shape of submitted forms. */
import type { RequestHandler } from "express";
import { sendError } from "./errors.ts";

/**
 * Rejects a form in which a field is not a single string, for example one sent
 * twice (which arrives as an array).
 *
 * @param fields - Names of the fields to check; absent fields are allowed
 * @returns Middleware answering 400 for any other shape
 */
export function requireStrings(...fields: string[]): RequestHandler {
  return (req, res, next) => {
    const wrong = fields.some((field) => {
      const value: unknown = req.body?.[field];
      return value !== undefined && typeof value !== "string";
    });
    if (wrong) {
      sendError(res, 400);
      return;
    }
    next();
  };
}
