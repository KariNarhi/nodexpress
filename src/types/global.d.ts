/**
 * @file Type declarations for what the middleware adds to Express. Used only by
 * the type checker; nothing here exists at runtime.
 */
import type { HydratedDocument } from "mongoose";
import type { ArticleDocument } from "../models/article.ts";
import type { IUser } from "../models/user.ts";

/** A saved user. */
type UserDocument = HydratedDocument<IUser>;
/** Flash messages grouped by type, e.g. `{ success: ["Saved"] }`. */
type FlashMessages = Record<string, string[]>;

// "Declaration merging": these add members to Express's own interfaces
declare global {
  namespace Express {
    // The logged in user, as loaded by Passport
    interface User extends UserDocument {}

    /** Added by config/flash.ts: call without arguments to read, with to write */
    interface Request {
      flash(): FlashMessages;
      flash(type: string, msg: string): void;
      // Set by loadOwnArticle
      article?: ArticleDocument;
    }

    // Available in every view
    interface Locals {
      user: User | null;
      getFlash: () => FlashMessages;
      csrfToken: () => string;
    }
  }
}

// What the app stores in `req.session`
declare module "express-session" {
  interface SessionData {
    flash?: FlashMessages;
    csrfToken?: string;
  }
}
