/** @file Behaviour that matters in production. */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, inject, it } from "vitest";
import {
  alerts,
  Client,
  newUser,
  registration,
  unique,
  useDatabase,
  users,
} from "../support/client.ts";
import { INTEGRATION_DATABASE } from "../support/databases.ts";
import { freePort, root, startServer } from "../support/server.ts";

useDatabase();

describe("operations", () => {
  it("reports its health", async () => {
    const res = await fetch(`${inject("baseUrl")}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("shows a 404 page without internal details", async () => {
    const res = await new Client().get("/no/such/page");
    expect(res.status).toBe(404);
    expect(res.text).toContain("does not exist");
    expect(res.text).not.toContain("node_modules");
  });

  it("exits instead of listening when MongoDB is unreachable", async () => {
    // Asynchronous on purpose: blocking this process for ten seconds would
    // leave fetch holding connections the shared server has since closed
    const run = promisify(execFile)(process.execPath, ["src/app.ts"], {
      cwd: root,
      env: {
        ...process.env,
        MONGO_URI: "mongodb://127.0.0.1:1/none",
        SESSION_SECRET: "test-secret",
      },
      timeout: 18_000,
    });
    await expect(run).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("Could not connect to MongoDB"),
      stdout: expect.not.stringContaining("Server started"),
    });
  }, 20_000);
});

describe("hardening", () => {
  it.each([
    ["/users/login", "username"],
    ["/users/register", "email"],
  ])("answers 400 to a repeated field on %s", async (url, field) => {
    const client = new Client();
    const body = new URLSearchParams({
      _csrf: await client.token(),
      ...registration(unique("user")),
    });
    body.append(field, "again");
    const res = await client.request(url, { method: "POST", body });
    expect(res.status).toBe(400);
  });

  it("creates one account for simultaneous registrations", async () => {
    const username = unique("user");
    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        new Client().post("/users/register", registration(username))
      )
    );
    expect(await users().countDocuments({ username })).toBe(1);
    const refused = attempts.filter((res) => res.status === 200);
    expect(refused).toHaveLength(4);
    for (const res of refused) {
      expect(alerts(res.text)).toEqual(["danger: Username is already taken"]);
    }
  });

  it("limits failed logins and registrations", async () => {
    const { username } = await newUser();
    const port = await freePort();
    const server = await startServer(port, INTEGRATION_DATABASE, {
      LOGIN_RATE_LIMIT: "2",
      REGISTER_RATE_LIMIT: "1",
    });
    try {
      const client = new Client(`http://localhost:${port}`);
      const login = (password: string) =>
        client.post("/users/login", { username, password });

      // Successful logins don't count
      for (let i = 0; i < 3; i++) {
        expect((await login("pw")).location).toBe("/");
      }
      expect((await login("wrong")).status).toBe(302);
      expect((await login("wrong")).status).toBe(302);
      expect((await login("pw")).status).toBe(429);

      const register = () =>
        client.post("/users/register", registration(unique("user")));
      expect((await register()).status).toBe(302);
      expect((await register()).status).toBe(429);
    } finally {
      server.kill();
    }
  });
});
