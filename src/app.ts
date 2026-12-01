/**
 * @file Entry point: configures Express and starts the server.
 *
 * A request passes through these steps in the order they are registered below:
 *
 *   1. security headers      and `/health`, answered right after them
 *   2. body parser           fills `req.body` from forms
 *   3. static files          anything found in `public/` is answered here
 *   4. session               loads `req.session` from the session cookie
 *   5. flash messages        adds `req.flash()` and `res.locals.getFlash()`
 *   6. CSRF protection       rejects unsafe requests without a valid token
 *   7. Passport              turns the session's user id into `req.user`
 *   8. `res.locals.user`     makes the user visible to the views
 *   9. route handler         reads or changes MongoDB through the models
 *  10. view or redirect      `res.render()` fills an EJS file from `views/`
 *  11. 404 and errors        config/errors.ts answers what is left over
 *
 * The server starts listening only after MongoDB is connected.
 */
import path from "node:path";
import MongoStore from "connect-mongo";
import express from "express";
import session from "express-session";
import mongoose from "mongoose";
import passport from "passport";
import csrfProtection from "./config/csrf.ts";
import setupDatabase from "./config/database.ts";
import { errorHandler, notFound } from "./config/errors.ts";
import flashMessages from "./config/flash.ts";
import configurePassport from "./config/passport.ts";
import Article from "./models/article.ts";
import articles from "./routes/articles.ts";
import users from "./routes/users.ts";

/** Project root: one level above `src/`, or above `dist/` in a built app. */
const root = path.join(import.meta.dirname, "..");

// The session secret signs the session cookie. In production a guessable
// default would let cookies be forged, so refuse to start without one.
if (!process.env.SESSION_SECRET) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production");
  }
  console.warn("SESSION_SECRET is not set, using the development secret");
}

/** Whether to send the session cookie over HTTPS only. */
const cookieSecure = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === "true"
  : process.env.NODE_ENV === "production";

// Without a database the app cannot work, so give up instead of listening
try {
  await setupDatabase();
} catch (err) {
  console.error("Could not connect to MongoDB:", (err as Error).message);
  process.exit(1);
}

/** The Express application. */
const app = express();

// Number of reverse proxies in front of the app. Behind one, this makes
// `req.secure` and `req.ip` describe the real client. Never trust more proxies
// than there are: clients could then fake their address.
app.set("trust proxy", Number(process.env.TRUST_PROXY) || 0);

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
  // Tell browsers to keep using HTTPS; meaningless over plain HTTP
  if (req.secure) {
    res.set("Strict-Transport-Security", "max-age=31536000");
  }
  next();
});

/**
 * Health check for containers and load balancers. Placed before the session,
 * so frequent checks create and read nothing.
 */
app.get("/health", (req, res) => {
  const connected =
    mongoose.connection.readyState === mongoose.ConnectionStates.connected;
  res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "unavailable",
  });
});

// View engine: `res.render("name", data)` renders `views/name.ejs`
app.set("views", path.join(root, "views"));
app.set("view engine", "ejs");

// Step 2: HTML forms arrive URL-encoded. Nothing sends JSON, so it isn't parsed
app.use(express.urlencoded({ extended: false }));

// Step 3: stylesheets and browser JavaScript
app.use(express.static(path.join(root, "public")));

// Step 4: sessions. The cookie holds only a signed session id; the data
// (login, CSRF token, flash messages) is stored in MongoDB, so it survives
// restarts and is shared between instances.
//  - resave / saveUninitialized: store a session only once it holds something
//  - sameSite "lax": the cookie is not sent with cross-site POST requests
//  - secure: the cookie is only sent over HTTPS
app.use(
  session({
    secret: process.env.SESSION_SECRET || "nodex",
    store: MongoStore.create({ client: mongoose.connection.getClient() }),
    resave: false,
    saveUninitialized: false,
    cookie: { sameSite: "lax", secure: cookieSecure },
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

// Step 11: anything no route answered, then errors from anywhere above
app.use(notFound);
app.use(errorHandler);

/** Port to listen on. */
const PORT = process.env.PORT || 3000;

/** The running HTTP server. */
const server = app.listen(PORT, (error) => {
  // For example, the port is already in use
  if (error) throw error;
  console.log("Server started on port " + PORT + "...");
});

/**
 * Stops cleanly: no new connections, finish running requests, then close the
 * database. Gives up after 10 seconds.
 *
 * @param signal - The signal that asked for the stop
 */
function shutdown(signal: NodeJS.Signals): void {
  console.log(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
}

// SIGTERM comes from Docker and process managers, SIGINT from Ctrl+C
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
