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

  it("does not touch the session when there is nothing to read", () => {
    const req = setup();
    req.flash();
    expect(req.session).toEqual({});
  });
});
