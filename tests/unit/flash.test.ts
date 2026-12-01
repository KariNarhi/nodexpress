/** @file Flash message middleware alone. */
import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import flashMessages from "../../src/config/flash.ts";

/**
 * Runs the middleware on an empty session.
 *
 * @returns The request, now with `flash()`
 */
function setup() {
  const req = { session: {} } as Request;
  const next = vi.fn();
  flashMessages(req, {} as Response, next);
  expect(next).toHaveBeenCalledOnce();
  return req;
}

describe("flash messages", () => {
  it("queues messages by type", () => {
    const req = setup();
    req.flash("success", "one");
    req.flash("success", "two");
    req.flash("danger", "three");
    expect(req.session.flash).toEqual({
      success: ["one", "two"],
      danger: ["three"],
    });
  });

  it("returns each message only once", () => {
    const req = setup();
    req.flash("success", "one");
    expect(req.flash()).toEqual({ success: ["one"] });
    expect(req.flash()).toEqual({});
  });

  it("saves a queued message before redirecting", () => {
    const calls: string[] = [];
    let finishSave = () => {};
    const req = {
      session: {
        save: (done: () => void) => {
          calls.push("save");
          finishSave = done;
        },
      },
    } as unknown as Request;
    const res = {
      redirect: (url: string) => calls.push(`redirect ${url}`),
    } as unknown as Response;
    flashMessages(req, res, vi.fn());

    req.flash("success", "one");
    res.redirect("/next");
    expect(calls).toEqual(["save"]);
    finishSave();
    expect(calls).toEqual(["save", "redirect /next"]);
  });

  it("redirects at once without a message", () => {
    const redirect = vi.fn();
    const res = { redirect } as unknown as Response;
    flashMessages({ session: {} } as Request, res, vi.fn());
    res.redirect("/next");
    expect(redirect).toHaveBeenCalledWith("/next");
  });

  it("does not touch the session when there is nothing to read", () => {
    const req = setup();
    req.flash();
    expect(req.session).toEqual({});
  });
});
