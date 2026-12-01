/** @file Registration, login and logout routes, mounted at `/users`. */
import bcrypt from "bcryptjs";
import { Router, type RequestHandler } from "express";
import { body, validationResult } from "express-validator";
import passport, { type AuthenticateOptions } from "passport";
import { requireStrings } from "../config/input.ts";
import { loginLimiter, registerLimiter } from "../config/rate-limit.ts";
import User from "../models/user.ts";

/** Router for everything under `/users`. */
const router = Router();

// GET /users/register: the empty form
router.get("/register", (req, res) => {
  res.render("register");
});

/**
 * Validation for the registration form. `.bail()` stops the username checks
 * after the first failure; `.custom()` runs our own test.
 */
const registerRules: RequestHandler[] = [
  body("name").notEmpty().withMessage("Name is required"),
  body("email")
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Email is not valid"),
  body("username")
    .notEmpty()
    .withMessage("Username is required")
    .bail()
    // Throwing marks the field invalid
    .custom(async (username) => {
      if (await User.exists({ username: username })) {
        throw new Error();
      }
    })
    .withMessage("Username is already taken"),
  body("password").notEmpty().withMessage("Password is required"),
  body("password2")
    .custom((value, { req }) => value === req.body.password)
    .withMessage("Passwords do not match"),
];

/** Runs before validation: attempt limit, then field shapes. */
const registerGuards: RequestHandler[] = [
  registerLimiter,
  requireStrings("name", "email", "username", "password", "password2"),
];

// POST /users/register: guards -> validation -> hash -> save -> log in -> home
router.post("/register", ...registerGuards, ...registerRules, async (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.render("register", {
      errors: errors.array(),
    });
  } else {
    // Only a salted hash of the password is stored (10 = bcrypt cost)
    const { name, email, username, password } = req.body;
    const newUser = new User({
      name: name,
      email: email,
      username: username,
      password: await bcrypt.hash(password, 10),
    });

    try {
      await newUser.save();
    } catch (err) {
      // 11000: the unique index refused it, because someone took the name
      // between the validation above and this save
      if ((err as { code?: number }).code !== 11000) throw err;
      res.render("register", {
        errors: [{ msg: "Username is already taken" }],
      });
      return;
    }
    // Log the new user in right away. Passport starts a new session;
    // keepSessionInfo copies the old session's data (such as the CSRF token)
    req.login(newUser, { session: true, keepSessionInfo: true }, (err) => {
      if (err) {
        return next(err);
      }
      req.flash(
        "success",
        `Welcome, ${newUser.name}! You are now registered and logged in.`
      );
      res.redirect("/");
    });
  }
});

// GET /users/login: the empty form
router.get("/login", (req, res) => {
  res.render("login");
});

/** What Passport does after checking the credentials. */
const loginOptions: AuthenticateOptions = {
  successRedirect: "/",
  failureRedirect: "/users/login",
  successFlash: "Logged in",
  // Keeps the strategy's message, shown as a red alert.
  // Passport accepts an object here, but its type definitions don't
  failureFlash: { type: "danger" } as unknown as string,
  // Logging in regenerates the session; this carries the flash message over
  keepSessionInfo: true,
};

// POST /users/login: guards, then the strategy in config/passport.ts
router.post(
  "/login",
  ...loginLimiter,
  requireStrings("username", "password"),
  (req, res, next) => {
    passport.authenticate("local", loginOptions)(req, res, next);
  }
);

// POST /users/logout: a POST, so that it needs the CSRF token
router.post("/logout", (req, res, next) => {
  req.logout((err) => {
    if (err) {
      return next(err);
    }
    req.flash("success", "You are logged out");
    res.redirect("/users/login");
  });
});

export default router;
