/** @file Login strategy and session functions, without a database. */
import bcrypt from "bcryptjs";
import type { PassportStatic } from "passport";
import { afterEach, describe, expect, it, vi } from "vitest";
import configurePassport from "../../src/config/passport.ts";
import User from "../../src/models/user.ts";

/** A Passport `done` callback. */
type Callback = (...args: unknown[]) => void;

// Capture what configurePassport registers
const passport = {
  use: vi.fn(),
  serializeUser: vi.fn(),
  deserializeUser: vi.fn(),
};
configurePassport(passport as unknown as PassportStatic);
const verify = passport.use.mock.calls[0]![0]._verify;
const serialize = passport.serializeUser.mock.calls[0]![0];
const deserialize = passport.deserializeUser.mock.calls[0]![0];

/** Calls a Passport style function and resolves with what it gave `done`. */
const done = (start: (callback: Callback) => void) =>
  new Promise<unknown[]>((resolve) => start((...args) => resolve(args)));

/** Runs the login strategy for the user "alice". */
const login = (password: string) =>
  done((callback) => verify("alice", password, callback));

/** A stored account; low bcrypt cost keeps the tests fast. */
const user = { id: "42", password: bcrypt.hashSync("secret", 4) };
/** Replaces the database lookup with a given result. */
const findOne = (result: Promise<unknown>) =>
  vi.spyOn(User, "findOne").mockReturnValue(result as never);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("local strategy", () => {
  it("accepts the right password", async () => {
    const query = findOne(Promise.resolve(user));
    expect(await login("secret")).toEqual([null, user]);
    expect(query).toHaveBeenCalledWith({ username: "alice" });
  });

  it("rejects a wrong password", async () => {
    findOne(Promise.resolve(user));
    expect(await login("wrong")).toEqual([
      null,
      false,
      { message: "Wrong password" },
    ]);
  });

  it("rejects an unknown user", async () => {
    findOne(Promise.resolve(null));
    expect(await login("secret")).toEqual([
      null,
      false,
      { message: "User not found" },
    ]);
  });

  it("passes database errors on", async () => {
    const error = new Error("down");
    findOne(Promise.reject(error));
    expect(await login("secret")).toEqual([error]);
  });
});

describe("session", () => {
  it("stores the user id", async () => {
    expect(await done((callback) => serialize(user, callback))).toEqual([
      null,
      "42",
    ]);
  });

  it("loads the user by that id", async () => {
    const query = vi
      .spyOn(User, "findById")
      .mockReturnValue(Promise.resolve(user) as never);
    expect(await done((callback) => deserialize("42", callback))).toEqual([
      null,
      user,
    ]);
    expect(query).toHaveBeenCalledWith("42");
  });
});
