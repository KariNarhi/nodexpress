/** @file CSRF middleware alone, with stand-in request and response objects. */
import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import csrfProtection from "../../src/config/csrf.ts";

const TOKEN = "a".repeat(64);

/** What to vary in the fake request. */
interface Options {
  method?: string;
  body?: Record<string, unknown>;
  header?: string;
  xhr?: boolean;
  url?: string;
  token?: string;
}

/**
 * Calls the middleware once.
 *
 * @param options - Properties of the fake request
 * @returns The fakes, for checking what the middleware did
 */
function run(options: Options = {}) {
  const req = {
    method: options.method ?? "POST",
    body: options.body,
    get: () => options.header,
    xhr: options.xhr ?? false,
    originalUrl: options.url ?? "/form",
    session: "token" in options ? { csrfToken: options.token } : {},
    flash: vi.fn(),
  };
  const res = { locals: {}, sendStatus: vi.fn(), redirect: vi.fn() };
  const next = vi.fn();
  csrfProtection(
    req as unknown as Request,
    res as unknown as Response,
    next
  );
  return { req, res: res as typeof res & { locals: Response["locals"] }, next };
}

describe("CSRF protection", () => {
  it.each(["GET", "HEAD", "OPTIONS"])("lets %s through", (method) => {
    expect(run({ method }).next).toHaveBeenCalledOnce();
  });

  it("accepts the token from the form or the header", () => {
    const form = run({ token: TOKEN, body: { _csrf: TOKEN } });
    const header = run({ token: TOKEN, method: "DELETE", header: TOKEN });
    expect(form.next).toHaveBeenCalledOnce();
    expect(header.next).toHaveBeenCalledOnce();
  });

  it.each([
    ["no token", { token: TOKEN }],
    ["a wrong token", { token: TOKEN, body: { _csrf: "b".repeat(64) } }],
    ["a short token", { token: TOKEN, body: { _csrf: "a" } }],
    ["a non-string token", { token: TOKEN, body: { _csrf: [TOKEN] } }],
    ["a session without a token", { body: { _csrf: TOKEN } }],
  ])("rejects %s", (_case, options) => {
    const { req, res, next } = run(options);
    expect(next).not.toHaveBeenCalled();
    expect(req.flash).toHaveBeenCalledWith(
      "danger",
      "Your form expired, please try again"
    );
    expect(res.redirect).toHaveBeenCalledWith("/form");
  });

  it.each([
    ["AJAX requests", { xhr: true }],
    ["methods other than POST", { method: "DELETE" }],
  ])("answers %s with 403", (_case, options) => {
    const { res, next } = run(options);
    expect(next).not.toHaveBeenCalled();
    expect(res.sendStatus).toHaveBeenCalledWith(403);
    expect(res.redirect).not.toHaveBeenCalled();
  });

  it("never redirects to another host", () => {
    const { res } = run({ url: "///evil.example/x" });
    expect(res.redirect).toHaveBeenCalledWith("/evil.example/x");
  });

  it("creates the token on first use and then keeps it", () => {
    const { req, res } = run({ method: "GET" });
    expect(req.session).toEqual({});
    const token = res.locals.csrfToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(res.locals.csrfToken()).toBe(token);
    expect(req.session).toEqual({ csrfToken: token });
  });
});
