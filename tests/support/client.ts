/** @file HTTP client and data helpers for the integration tests. */
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { afterAll, beforeAll, expect, inject } from "vitest";
import { INTEGRATION_DATABASE } from "./databases.ts";

/** A minimal browser: keeps the session cookie and does not follow redirects. */
export class Client {
  /** Session cookie, as `name=value`. */
  cookie = "";
  /** Address of the app. */
  base: string;

  /**
   * @param base - Another server than the shared one
   */
  constructor(base: string = inject("baseUrl")) {
    this.base = base;
  }

  /**
   * Sends a request to the app under test.
   *
   * @param url - Path, such as `/users/login`
   * @param init - Standard `fetch` options
   * @returns Status, redirect target, headers and body
   */
  async request(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    if (this.cookie) headers.set("Cookie", this.cookie);
    const res = await fetch(this.base + url, {
      ...init,
      headers,
      redirect: "manual",
    });
    // Remember a new or replaced session cookie
    const [setCookie] = res.headers.getSetCookie();
    if (setCookie) this.cookie = setCookie.split(";")[0]!;
    return {
      status: res.status,
      location: res.headers.get("location"),
      headers: res.headers,
      text: await res.text(),
    };
  }

  /**
   * @param url - Path to read
   * @returns The response to a GET request
   */
  get(url: string) {
    return this.request(url);
  }

  /**
   * Posts a form exactly as given, without adding a token.
   *
   * @param url - Form target
   * @param fields - Form fields
   */
  send(url: string, fields: Record<string, string>) {
    return this.request(url, {
      method: "POST",
      body: new URLSearchParams(fields),
    });
  }

  /**
   * Reads this session's CSRF token from the login page, as a browser would.
   *
   * @returns The 64-character token
   */
  async token() {
    const { text } = await this.get("/users/login");
    const match = text.match(/name="_csrf" value="([0-9a-f]{64})"/);
    expect(match, "no CSRF token on the page").toBeTruthy();
    return match![1]!;
  }

  /**
   * Posts a form like the app's pages do, with the CSRF token.
   *
   * @param url - Form target
   * @param fields - Form fields
   */
  async post(url: string, fields: Record<string, string> = {}) {
    return this.send(url, { _csrf: await this.token(), ...fields });
  }

  /**
   * Sends DELETE as public/js/main.js does it.
   *
   * @param url - Article path
   * @param token - Overrides this session's CSRF token
   */
  async delete(url: string, token?: string) {
    return this.request(url, {
      method: "DELETE",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        "X-CSRF-Token": token ?? (await this.token()),
      },
    });
  }

  /**
   * @param url - Page to read
   * @returns The alerts shown there; reading consumes flash messages
   */
  async alerts(url: string) {
    return alerts((await this.get(url)).text);
  }
}

/**
 * Extracts the alerts from a page.
 *
 * @param html - Page source
 * @returns Entries such as `"success: Article added"`
 */
export function alerts(html: string) {
  const found = html.matchAll(/<div class="(alert [^"]*)"[^>]*>([^<]*)/g);
  return [...found].map(([, classes, message]) => {
    const type = classes!.match(/alert-(success|danger)/)?.[1];
    return `${type}: ${message!.trim()}`;
  });
}

/**
 * Connects the test file to the database, for asserting what was saved.
 * Call once at the top of a file.
 */
export function useDatabase() {
  beforeAll(async () => {
    await mongoose.connect(INTEGRATION_DATABASE);
  });
  afterAll(async () => {
    await mongoose.disconnect();
  });
}

/** Raw `articles` collection. */
export const articles = () => mongoose.connection.db!.collection("articles");
/** Raw `users` collection. */
export const users = () => mongoose.connection.db!.collection("users");
/**
 * Test files share one database, so every test makes its own names.
 *
 * @param prefix - Start of the name
 */
export const unique = (prefix: string) =>
  prefix + randomBytes(4).toString("hex");

/**
 * Valid registration form fields.
 *
 * @param username - Also used for the name and email
 */
export function registration(username: string) {
  return {
    name: username,
    email: `${username}@example.com`,
    username,
    password: "pw",
    password2: "pw",
  };
}

/**
 * Registers a new user, who is thereby logged in.
 *
 * @returns The logged in client and the username
 */
export async function newUser() {
  const client = new Client();
  const username = unique("user");
  const res = await client.post("/users/register", registration(username));
  expect(res.location).toBe("/");
  await client.get("/"); // consume the welcome message
  return { client, username };
}

/**
 * Creates an article through the app and reads it back from the database.
 *
 * @param client - A logged in client, who becomes the author
 * @param title - Article title
 * @returns The article's id, title and author id
 */
export async function newArticle(client: Client, title = unique("title")) {
  await client.post("/articles/add", { title, body: "original" });
  await client.get("/");
  const article = await articles().findOne({ title });
  expect(article, "article was not saved").toBeTruthy();
  return { id: String(article!._id), title, author: String(article!.author) };
}

/**
 * Asserts that an article still has its original content.
 *
 * @param article - As returned by `newArticle`
 */
export async function expectUntouched(article: { id: string; title: string }) {
  const saved = await articles().findOne({ title: article.title });
  expect(String(saved?._id)).toBe(article.id);
  expect(saved?.body).toBe("original");
}
