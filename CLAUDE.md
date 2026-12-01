# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A simple exercise using Node, Express and MongoDB: a server-rendered (EJS) article CRUD app with local username/password login. TypeScript, ES modules, no build step.

## Commands

- `npm install` — install dependencies. Requires Node 22.18 or newer, which runs `.ts` files directly.
- `npm start` — run `src/app.ts` on `PORT` (default 3000). `npm run dev` does the same and restarts on changes.
- `npm run typecheck` — `tsc` only checks types; Node strips them at runtime without checking, so run this after changes.
- MongoDB must be reachable at `MONGO_URI` (default `mongodb://localhost:27017/nodexpressDB`).
- `SESSION_SECRET` is required when `NODE_ENV=production`; otherwise a development secret is used with a warning.
- `npm run build` compiles to `dist/` (`tsconfig.build.json`); `npm run start:prod` runs it. `views/` and `public/` are read from the project root by both `src/` and `dist/`.
- `Dockerfile` and `docker-compose.yml` have never been built or run.

## Testing

- `npm test` — Vitest (`vitest.config.ts`): the `unit` project (`src/config/`, no database) and the `integration` project, which starts the real app and calls it over HTTP. `npm run test:unit` and `npm run test:watch` also exist.
- `npm run test:browser` — Playwright (`playwright.config.ts`) in its own Chromium and Firefox builds; keep it to those two. First time: `npx playwright install chromium firefox`.
- `npm run test:all` runs both.
- One test: `npx vitest run -t "lets the author delete"`, or `npx playwright test delete.spec.ts --project=firefox -g "network error"`.
- Reports: `npm run report:vitest` and `npm run report:browser` serve the HTML reports from `reports/`.

Integration and browser tests need a local MongoDB. They use and drop `nodexpress_test` and `nodexpress_e2e` (`tests/support/databases.ts`). Tests share a server and database, so create unique data in each.

Browser tests import `test` from `tests/browser/fixtures.ts`, which fails a test on console errors and CSP violations. Wait for the page to finish loading (`waitForURL`, `waitForLoadState`) before using anything `main.js` wires up. Pages load CSS and fonts from jsDelivr, so these tests need network access.

There is no linter.

Because Node only strips types: relative imports need the `.ts` extension, type-only imports need `import type`, and syntax that emits code (`enum`, `namespace`, parameter properties) is not allowed. `public/js/main.js` is a plain JavaScript ES module using only browser APIs.

## Architecture

`src/app.ts` wires everything: DB connection (`config/database.ts`), middleware, the Passport strategy (`config/passport.ts`), the `/` article list, and the `routes/articles.ts` and `routes/users.ts` routers (paths relative to `src/`). Additions to `req`, `res.locals`, the session and `Express.User` are declared in `src/types/global.d.ts`. There is no controller or service layer; route handlers use the Mongoose models directly.

The server connects to MongoDB before listening. Middleware order matters: security headers and `/health` → body parser (forms only) → static → session (stored in MongoDB) → flash → CSRF → Passport → routes → 404 and error handler (`config/errors.ts`). A middleware after Passport sets `res.locals.user`, which `views/partials/header.ejs` and `views/article.ejs` use to decide what to show.

Each page in `views/` includes `partials/header` and `partials/footer`; there is no layout engine. EJS throws on undefined variables, so read optional values as `locals.x`. Output data with `<%= %>` inside quoted attributes; `<%- %>` is only for `include`.

Request feedback reaches the page in two ways, both rendered by `partials/header.ejs` as alerts with a close button (handled in `public/js/main.js`, not Bootstrap's alert plugin). Only flash messages (`data-autodismiss`) fade out on their own:

- `req.flash(type, msg)` (our own middleware in `config/flash.ts`), shown by `partials/messages.ejs`, which reads them through `res.locals.getFlash()`. `type` becomes the Bootstrap `alert-<type>` class. Don't add `express-messages` (renders nothing with Express 5) or `connect-flash` (deprecated Node APIs).
- An `errors` array of `{ msg }` passed to `res.render` for validation failures (`validationResult(req).array()` from `express-validator`, with rule arrays defined in the route files; spread them into the route (`...articleRules`) so handler types are inferred).

`Article.author` stores the user's `_id` as a **string**, not a ref, so there is no `populate`: the single-article route looks up the `User` separately, and ownership checks compare it with the string `req.user.id` (not the `_id` ObjectId).

Deletion is the one client-side flow: `public/js/main.js` sends an AJAX `DELETE /articles/:id` from the button on the article page. There are no client-side libraries.

Route handlers are `async` without `try/catch`: Express 5 sends rejected promises to its default error handler.

## Styling

Bootstrap 5.3 CSS (no Bootstrap JS) and the Bebas Neue and Poppins fonts come from jsDelivr, pinned with `integrity` hashes in `partials/header.ejs`; recompute a hash when changing a version.

`public/css/gta-vi-theme.css` is a portable theme (`app-body`, `app-nav`, `app-title`, `app-input`, `btn-suggest` for primary and `btn-clear` for secondary actions); leave it generic. App-specific styles go in `public/css/style.css`, which loads last. Put page content in an `app-panel` so text stays readable on the gradient. Tests rely on the button texts and on the markup of article links and alerts.

## Production behaviour

- Sessions are saved asynchronously, and `express-session` sends headers before saving finishes. `config/flash.ts` therefore saves before redirecting when a message is queued; a handler that changes the session and answers without a redirect must call `req.session.save()` first (see the DELETE route).
- Don't use express-rate-limit's `skipSuccessfulRequests`: browsers drop redirect responses early and the successes stay counted (`config/rate-limit.ts`). Tests raise the limits through `LOGIN_RATE_LIMIT` / `REGISTER_RATE_LIMIT`.
- Mongoose runs with `sanitizeFilter`; a query that needs operators such as `$ne` must wrap them in `mongoose.trusted()`.
- Use `sendError()` for error pages, and `sendStatus` only for `req.xhr`.

## Authorization

Both helpers are at the bottom of `routes/articles.ts`. Every route that changes data needs `ensureAuthenticated`; routes acting on an existing article also need `loadOwnArticle`, which checks ownership and sets `req.article`. For AJAX requests they answer with a status code instead of a redirect. Never take `author` from the request body.

## CSRF and security headers

`config/csrf.ts` rejects every request other than GET, HEAD and OPTIONS without the session's token, so GET routes must not change data. New forms need `<input type="hidden" name="_csrf" value="<%= csrfToken() %>">`; `fetch` calls send the token in an `X-CSRF-Token` header, plus `X-Requested-With: XMLHttpRequest` so the server answers with status codes (`req.xhr`) instead of redirects.

`src/app.ts` sets a strict Content-Security-Policy: inline scripts and styles are blocked, and any new CDN asset must be added to it. No CORS headers are sent.

Login passes `keepSessionInfo: true` so the success flash survives Passport's session regeneration.
