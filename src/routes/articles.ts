/**
 * @file Article routes, mounted at `/articles`.
 *
 * Handlers are `async` without `try/catch`: Express 5 turns a rejected promise
 * into an error response.
 */
import { Router, type RequestHandler } from "express";
import { body, validationResult } from "express-validator";
import mongoose from "mongoose";
import { sendError } from "../config/errors.ts";
import Article from "../models/article.ts";
import User from "../models/user.ts";

/** Router for everything under `/articles`. */
const router = Router();

// GET /articles/add: the empty form
router.get("/add", ensureAuthenticated, (req, res) => {
  res.render("add_article", {
    title: "Add Article",
  });
});

/**
 * Validation for the add and edit forms. Each rule records its error on the
 * request; the handler collects them with `validationResult(req)`.
 */
const articleRules: RequestHandler[] = [
  body("title").notEmpty().withMessage("Title is required!"),
  body("body").notEmpty().withMessage("Body is required!"),
];

// POST /articles/add: login check -> validation -> save -> redirect home
router.post("/add", ensureAuthenticated, ...articleRules, async (req, res) => {
  // Get errors
  const errors = validationResult(req);

  // Invalid: show the form again with the messages
  if (!errors.isEmpty()) {
    res.render("add_article", {
      title: "Add Article",
      errors: errors.array(),
    });
  } else {
    // Valid: the author comes from the session, never from the form
    const article = new Article();
    article.title = req.body.title;
    article.author = req.user!.id;
    article.body = req.body.body;

    await article.save();
    // The message appears on the page we redirect to
    req.flash("success", "Article added");
    res.redirect("/");
  }
});

// GET /articles/edit/:id: the form, filled in. Only for the author
router.get("/edit/:id", ensureAuthenticated, loadOwnArticle, (req, res) => {
  res.render("edit_article", {
    title: "Edit article",
    article: req.article,
  });
});

// POST /articles/edit/:id: login -> ownership -> validation -> update
router.post(
  "/edit/:id",
  ensureAuthenticated,
  loadOwnArticle,
  ...articleRules,
  async (req, res) => {
    // Set by loadOwnArticle, so it exists here
    const article = req.article!;
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      // Invalid: keep what was typed, without saving it
      res.render("edit_article", {
        title: "Edit article",
        errors: errors.array(),
        article: {
          _id: article._id,
          title: req.body.title,
          body: req.body.body,
        },
      });
      return;
    }

    // Only title and body can change, never the author
    await Article.updateOne(
      { _id: article._id },
      { title: req.body.title, body: req.body.body }
    );
    req.flash("success", "Article updated");
    res.redirect("/");
  }
);

// DELETE /articles/:id: called by `fetch` in public/js/main.js, not by a form.
// The flash message is stored now and shown when the script then loads "/".
router.delete(
  "/:id",
  ensureAuthenticated,
  loadOwnArticle,
  async (req, res, next) => {
    await Article.deleteOne({ _id: req.article!._id });
    req.flash("success", "Article deleted");
    // As with redirects (config/flash.ts): save before answering, because the
    // script loads the home page as soon as the answer starts to arrive
    req.session.save((err) => {
      if (err) return next(err);
      res.send("Success");
    });
  }
);

// GET /articles/:id: public page. Registered after "/add" so that "add" is
// not taken for an id
router.get("/:id", async (req, res) => {
  const article = await findArticle(req.params.id);
  if (!article) {
    sendError(res, 404);
    return;
  }
  // Look up the author's name; their account may no longer exist
  const user = mongoose.isValidObjectId(article.author)
    ? await User.findById(article.author)
    : null;
  res.render("article", {
    article: article,
    author: user ? user.name : "Unknown",
  });
});

/**
 * Looks up an article without throwing on a malformed id.
 *
 * @param id - The `:id` part of the URL
 * @returns The article, or `null` for malformed as well as unknown ids
 */
async function findArticle(id: unknown) {
  return mongoose.isValidObjectId(id) ? Article.findById(id) : null;
}

/**
 * Access control: lets only logged in users continue.
 *
 * @param req - `isAuthenticated()` is provided by Passport
 * @param res - Answers 401 to scripts, or redirects visitors to the login page
 * @param next - Called for logged in users
 */
function ensureAuthenticated(
  ...[req, res, next]: Parameters<RequestHandler>
): void {
  if (req.isAuthenticated()) {
    return next();
  }
  if (req.xhr) {
    res.sendStatus(401);
    return;
  }
  req.flash("danger", "Please log in");
  res.redirect("/users/login");
}

/**
 * Access control for one article: it must exist and belong to the user.
 * Use after `ensureAuthenticated`, which guarantees `req.user`.
 *
 * @param req - Reads `params.id`; gets `req.article` on success
 * @param res - Answers 404, or 403 / a redirect for someone else's article
 * @param next - Called when the user owns the article
 */
async function loadOwnArticle(
  ...[req, res, next]: Parameters<RequestHandler>
): Promise<void> {
  const article = await findArticle(req.params.id);
  if (!article) {
    if (req.xhr) {
      res.sendStatus(404);
      return;
    }
    sendError(res, 404);
    return;
  }
  // Both are id strings
  if (article.author !== req.user!.id) {
    if (req.xhr) {
      res.sendStatus(403);
      return;
    }
    req.flash("danger", "Not authorized!");
    return res.redirect("/");
  }
  req.article = article;
  next();
}

export default router;
