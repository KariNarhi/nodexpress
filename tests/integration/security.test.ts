/** @file Security headers, CSRF protection and startup safety. */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  Client,
  expectUntouched,
  newArticle,
  newUser,
  useDatabase,
} from "../support/client.ts";
import { root } from "../support/server.ts";

useDatabase();

describe("security", () => {
  it("sends strict headers and loads only its own script", async () => {
    const { headers, text } = await new Client().get("/");
    expect(headers.get("content-security-policy")).toContain(
      "script-src 'self';"
    );
    expect(headers.get("content-security-policy")).toContain(
      "style-src 'self' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net;"
    );
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("referrer-policy")).toBe("same-origin");
    expect(headers.get("access-control-allow-origin")).toBeNull();
    expect(headers.get("x-powered-by")).toBeNull();
    expect(text.match(/<script[^>]*>/g)).toEqual([
      '<script type="module" src="/js/main.js">',
    ]);
  });

  it("refuses a missing or foreign CSRF token", async () => {
    const { client } = await newUser();
    const article = await newArticle(client);
    const foreign = await (await newUser()).client.token();
    const url = `/articles/edit/${article.id}`;
    const fields = { title: "changed", body: "changed" };

    // Missing, from another session, and malformed
    const badTokens: Record<string, string>[] = [
      {},
      { _csrf: foreign },
      { _csrf: "short" },
    ];
    for (const token of badTokens) {
      const res = await client.send(url, { ...fields, ...token });
      expect(res.location).toBe(url);
      expect(await client.alerts(url)).toEqual([
        "danger: Your form expired, please try again",
      ]);
    }
    const res = await client.delete(`/articles/${article.id}`, foreign);
    expect(res.status).toBe(403);
    await expectUntouched(article);
  });

  it("does not redirect a rejected form to another site", async () => {
    const res = await new Client().send("//evil.example/x", {});
    expect(res.location).toBe("/evil.example/x");
  });

  it("refuses to start in production without a session secret", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production" };
    delete env.SESSION_SECRET;
    // Runs the app to completion: it should exit with an error at once
    const result = spawnSync(process.execPath, ["src/app.ts"], {
      cwd: root,
      env,
      encoding: "utf8",
      timeout: 10_000,
    });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("SESSION_SECRET must be set in production");
  });
});
