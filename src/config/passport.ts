/** @file Username and password authentication with Passport. */
import bcrypt from "bcryptjs";
import type { PassportStatic } from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import User from "../models/user.ts";

/**
 * Registers the login strategy and how a user is kept in the session.
 *
 * `done(error, user, info)` is Passport's callback: a user means success,
 * `false` means refused, with `info.message` shown to the visitor.
 *
 * @param passport - The Passport instance to configure
 */
export default function configurePassport(passport: PassportStatic): void {
  // Runs on POST /users/login with the form's username and password
  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        // 1. Find the account
        const user = await User.findOne({ username: username });
        if (!user) {
          return done(null, false, { message: "User not found" });
        }

        // 2. Compare the typed password with the stored hash
        const isMatch = await bcrypt.compare(password, user.password);
        if (isMatch) {
          return done(null, user);
        }
        return done(null, false, { message: "Wrong password" });
      } catch (err) {
        // Unexpected failures (such as a database error) become a 500 response
        return done(err);
      }
    })
  );

  // After login: only the user's id is written into the session
  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  // On later requests: the id is turned back into the user, as `req.user`
  passport.deserializeUser((id: string, done) => {
    User.findById(id).then((user) => done(null, user), done);
  });
}
