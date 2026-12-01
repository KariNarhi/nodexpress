/**
 * @file Entry point: configures Express and starts the server.
 *
 * A request passes through these steps in the order they are registered below:
 *
 *   1. security headers
 *   2. body parsers          fill `req.body`
 *   3. static files          anything found in `public/` is answered here
 *   4. session               loads `req.session` from the session cookie
 *   5. flash messages        adds `req.flash()` and `res.locals.getFlash()`
 *   6. CSRF protection       rejects unsafe requests without a valid token
 *   7. Passport              turns the session's user id into `req.user`
 *   8. `res.locals.user`     makes the user visible to the views
 *   9. route handler         reads or changes MongoDB through the models
 *  10. view or redirect      `res.render()` fills an EJS file from `views/`
 */
import path from "node:path";
import express from "express";
import session from "express-session";
import passport from "passport";
import csrfProtection from "./config/csrf.ts";
import setupDatabase from "./config/database.ts";
import flashMessages from "./config/flash.ts";
import configurePassport from "./config/passport.ts";
import Article from "./models/article.ts";
import articles from "./routes/articles.ts";
import users from "./routes/users.ts";

/** Project root. `views/` and `public/` live here, one level above `src/`. */
const root = path.join(import.meta.dirname, "..");

// The session secret signs the session cookie. In production a guessable
// default would let cookies be forged, so refuse to start without one.
if (!process.env.SESSION_SECRET) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production");
  }
  console.warn("SESSION_SECRET is not set, using the development secret");
}

/** The Express application. */
const app = express();

// Open the MongoDB connection. Mongoose queues queries until it is ready.
setupDatabase();

/**
 * Content-Security-Policy: what the browser may load for these pages.
 * Scripts only from this app, styles and fonts also from jsDelivr.
 * New external assets must be added here.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://cdn.jsdelivr.net",
  "font-src https://cdn.jsdelivr.net",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// Step 1: security headers on every response. Don't advertise Express.
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
  });
  next();
});

// View engine: `res.render("name", data)` renders `views/name.ejs`
app.set("views", path.join(root, "views"));
app.set("view engine", "ejs");

// Step 2: HTML forms arrive URL-encoded; JSON bodies are parsed too
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Step 3: stylesheets and browser JavaScript
app.use(express.static(path.join(root, "public")));

// Step 4: sessions. The cookie holds only a signed session id; the data
// (login, CSRF token, flash messages) stays on the server, in memory.
//  - resave / saveUninitialized: store a session only once it holds something
//  - sameSite "lax": the cookie is not sent with cross-site POST requests
app.use(
  session({
    secret: process.env.SESSION_SECRET || "nodex",
    resave: false,
    saveUninitialized: false,
    cookie: { sameSite: "lax" },
  })
);

// Step 5: one-time messages. A handler calls `req.flash(type, text)`, usually
// before redirecting; the next rendered page shows it.
app.use(flashMessages);
app.use(function (req, res, next) {
  // Read lazily, so messages are only consumed when a view is rendered
  res.locals.getFlash = () => req.flash();
  next();
});

// Step 6: CSRF protection (needs the body parsers, session and flash above)
app.use(csrfProtection);

// Step 7: register how users are verified and stored in the session
configurePassport(passport);

// Then restore `req.user` from the session on each request
app.use(passport.initialize());
app.use(passport.session());

// Step 8: `res.locals` is readable in every view, for the navbar and
// the author-only buttons
app.use((req, res, next) => {
  res.locals.user = req.user || null;
  next();
});

/**
 * Home page: lists all articles.
 * Data flow: MongoDB -> `articles` -> `views/index.ejs`.
 */
app.get("/", async (req, res) => {
  const articles = await Article.find({});
  res.render("index", {
    title: "Articles",
    articles: articles,
  });
});

// Step 9: the rest of the routes live in their own routers
app.use("/articles", articles);
app.use("/users", users);

/** Port to listen on. */
const PORT = process.env.PORT || 3000;

// Start server
app.listen(PORT, () => {
  console.log("Server started on port " + PORT + "...");
});
