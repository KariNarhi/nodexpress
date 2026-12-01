# Nodexpress

A small server-rendered article app built with Node.js, Express and MongoDB. Visitors can read articles; registered users can write them, and edit and delete their own. It is a learning exercise.

## Features

- Registration, which logs you in straight away, plus login and logout
- Adding, editing and deleting articles; only the author can change an article
- A confirmation dialog before deleting
- Status messages that can be closed and fade out on their own
- Server-side form validation
- A responsive, GTA VI-inspired "Vice City" design
- Hashed passwords, CSRF protection and a strict Content-Security-Policy
- Rate limits on login and registration
- A production build, a health check, error pages and clean shutdown

## Tech stack

| Area           | Used                                                        |
| -------------- | ----------------------------------------------------------- |
| Language       | TypeScript 7, run directly by Node.js (no build step)       |
| Server         | Express 5                                                   |
| Views          | EJS                                                         |
| Database       | MongoDB with Mongoose 9                                     |
| Authentication | Passport (local strategy), bcryptjs, express-session        |
| Validation     | express-validator                                           |
| Frontend       | Bootstrap 5.3 CSS, a Vice City theme and plain browser JavaScript |
| Testing        | Vitest 5 and Playwright                                     |

## Requirements

- [Node.js](https://nodejs.org/) 22.18 or newer in the 22.x line, 24, or 26 or newer
- npm
- A running [MongoDB](https://www.mongodb.com/docs/manual/installation/) server (developed with 9.0)

## Getting started

```bash
npm install
npm start
```

Make sure MongoDB is running first, then open <http://localhost:3000>. The database and its collections are created when you first save something.

Use `npm run dev` while developing; it restarts the server when files change.

## Configuration

All settings are optional environment variables.

| Variable         | Default                                  | Purpose                                                              |
| ---------------- | ---------------------------------------- | -------------------------------------------------------------------- |
| `PORT`           | `3000`                                   | Port the server listens on                                           |
| `MONGO_URI`      | `mongodb://localhost:27017/nodexpressDB` | MongoDB connection string                                            |
| `SESSION_SECRET` | a development value, with a warning      | Signs the session cookie. **Required in production**                 |
| `NODE_ENV`       | not set                                  | With `production`, the app refuses to start without `SESSION_SECRET` |
| `COOKIE_SECURE`       | `true` in production                     | Send the session cookie over HTTPS only                              |
| `TRUST_PROXY`         | `0`                                      | Number of reverse proxies in front of the app                        |
| `LOGIN_RATE_LIMIT`    | `10`                                     | Failed logins per IP in 15 minutes                                   |
| `REGISTER_RATE_LIMIT` | `20`                                     | Registration attempts per IP in an hour                              |

For example:

```bash
PORT=4000 SESSION_SECRET="a long random string" npm start
```

## Scripts

| Command                  | Does                                                     |
| ------------------------ | -------------------------------------------------------- |
| `npm start`              | Starts the app                                           |
| `npm run dev`            | Starts the app and restarts it on changes                |
| `npm run build`          | Compiles the app into `dist/`                            |
| `npm run start:prod`     | Starts the built app in production mode                  |
| `npm run typecheck`      | Checks types. Node does not do this when it runs the app |
| `npm test`               | Runs the Vitest unit and integration tests               |
| `npm run test:unit`      | Runs only the unit tests                                 |
| `npm run test:watch`     | Runs Vitest in watch mode                                |
| `npm run test:browser`   | Runs the Playwright browser tests                        |
| `npm run test:all`       | Runs Vitest and then Playwright                          |
| `npm run report:vitest`  | Serves the Vitest HTML report                            |
| `npm run report:browser` | Opens the Playwright HTML report                         |

## Production

```bash
npm ci
npm run build
SESSION_SECRET="$(openssl rand -hex 32)" npm run start:prod
```

The built app needs `dist/`, `views/`, `public/`, `package.json`, `package-lock.json` and the production dependencies (`npm ci --omit=dev`). `.env.example` lists the settings; to load them from a file, run `NODE_ENV=production node --env-file=.env dist/app.js`.

- **HTTPS is required.** In production the session cookie is sent only over HTTPS, so logging in does not work over plain HTTP. Put a TLS-terminating proxy in front and set `TRUST_PROXY=1`. For a local trial without HTTPS, set `COOKIE_SECURE=false`.
- `GET /health` answers `200` when the database is connected and `503` otherwise.
- The app exits if it cannot reach MongoDB at startup, and shuts down cleanly on `SIGTERM`.

### Docker (untested)

A `Dockerfile` and `docker-compose.yml` are included, but they **have not been built or run**.

```bash
SESSION_SECRET="$(openssl rand -hex 32)" docker compose up --build
```

## Testing

| Tests                                      | Location             | Needs                   |
| ------------------------------------------ | -------------------- | ----------------------- |
| Unit                                       | `tests/unit/`        | nothing                 |
| Integration: the running app over HTTP     | `tests/integration/` | MongoDB                 |
| Browser: Playwright's Chromium and Firefox | `tests/browser/`     | MongoDB, network access |

Before running the browser tests for the first time, download the browsers:

```bash
npx playwright install chromium firefox
```

The tests use their own databases, `nodexpress_test` and `nodexpress_e2e`, and **drop them** when they run. Your `nodexpressDB` data is not touched.

To run a single test:

```bash
npx vitest run -t "lets the author delete"
npx playwright test delete.spec.ts --project=firefox -g "network error"
```

HTML reports are written to `reports/`. Run the tests, then open them with the `report:` scripts.

## Project structure

```
src/
  app.ts        Application setup and server start
  config/       Database, Passport, CSRF and flash messages
  models/       Mongoose models: Article and User
  routes/       Article and user routes
  types/        Type declarations
views/          EJS pages, with shared parts in partials/
public/         Stylesheets and browser JavaScript
tests/          Unit, integration and browser tests
```

## Routes

| Method    | Path                 | Purpose           | Access    |
| --------- | -------------------- | ----------------- | --------- |
| GET       | `/`                  | List articles     | Anyone    |
| GET       | `/articles/:id`      | Show an article   | Anyone    |
| GET, POST | `/articles/add`      | Write an article  | Logged in |
| GET, POST | `/articles/edit/:id` | Edit an article   | Author    |
| DELETE    | `/articles/:id`      | Delete an article | Author    |
| GET, POST | `/users/register`    | Create an account | Anyone    |
| GET, POST | `/users/login`       | Log in            | Anyone    |
| POST      | `/users/logout`      | Log out           | Anyone    |

Every POST and DELETE request must include the session's CSRF token.

## Known limitations

- Not deployed anywhere. Still missing for real use: TLS termination, log collection, monitoring and database backups.
- Rate limit counts are kept in memory, so each server instance counts separately.
- The Docker files are untested.
- The page styling needs network access, because Bootstrap's CSS and the fonts (Bebas Neue, Poppins) come from the jsDelivr CDN.
- There is no linter or CI setup.

## License

[MIT](LICENSE) © Kari Närhi
