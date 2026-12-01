/** @file Registration, login and logout through HTTP. */
import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import {
  alerts,
  Client,
  newUser,
  registration,
  unique,
  useDatabase,
  users,
} from "../support/client.ts";

useDatabase();

describe("registration", () => {
  it("logs the new user in", async () => {
    const client = new Client();
    const username = unique("user");
    const res = await client.post("/users/register", registration(username));
    expect(res.location).toBe("/");

    const home = await client.get("/");
    expect(alerts(home.text)).toEqual([
      `success: Welcome, ${username}! You are now registered and logged in.`,
    ]);
    expect(home.text).toContain(">Logout<");
  });

  it("stores only a hash of the password", async () => {
    const { username } = await newUser();
    const saved = await users().findOne({ username });
    expect(saved?.password).not.toBe("pw");
    expect(await bcrypt.compare("pw", saved!.password)).toBe(true);
  });

  it("rejects a taken username", async () => {
    const { username } = await newUser();
    const res = await new Client().post(
      "/users/register",
      registration(username)
    );
    expect(alerts(res.text)).toEqual(["danger: Username is already taken"]);
    expect(await users().countDocuments({ username })).toBe(1);
  });

  // Table test: each row spoils one field of an otherwise valid form
  it.each([
    ["a missing name", { name: "" }, ["Name is required"]],
    [
      "a missing email",
      { email: "" },
      ["Email is required", "Email is not valid"],
    ],
    ["a malformed email", { email: "nope" }, ["Email is not valid"]],
    ["a missing username", { username: "" }, ["Username is required"]],
    [
      "a missing password",
      { password: "", password2: "" },
      ["Password is required"],
    ],
    [
      "different passwords",
      { password2: "other" },
      ["Passwords do not match"],
    ],
  ])("rejects %s", async (_case, wrong, messages) => {
    const fields = { ...registration(unique("user")), ...wrong };
    const res = await new Client().post("/users/register", fields);
    expect(alerts(res.text)).toEqual(messages.map((m) => `danger: ${m}`));
    expect(await users().countDocuments({ email: fields.email })).toBe(0);
  });
});

describe("login and logout", () => {
  it.each([
    ["a wrong password", {}, "Wrong password"],
    ["an unknown user", { username: "nobody" }, "User not found"],
  ])("rejects %s", async (_case, wrong, message) => {
    const { username } = await newUser();
    const client = new Client();
    const res = await client.post("/users/login", {
      username,
      password: "wrong",
      ...wrong,
    });
    expect(res.location).toBe("/users/login");
    expect(await client.alerts("/users/login")).toEqual([`danger: ${message}`]);
  });

  it("logs in on a new session", async () => {
    const { username } = await newUser();
    const client = new Client();
    await client.token();
    // A new session id after login prevents "session fixation"
    const anonymous = client.cookie;

    const res = await client.post("/users/login", { username, password: "pw" });
    expect(res.location).toBe("/");
    expect(client.cookie).not.toBe(anonymous);
    expect(await client.alerts("/")).toEqual(["success: Logged in"]);
  });

  it("logs out by POST only", async () => {
    const { client } = await newUser();
    expect((await client.get("/users/logout")).status).toBe(404);

    const res = await client.post("/users/logout");
    expect(res.location).toBe("/users/login");
    expect(await client.alerts("/users/login")).toEqual([
      "success: You are logged out",
    ]);
    expect((await client.get("/articles/add")).location).toBe("/users/login");
  });
});
