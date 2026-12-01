/** @file Reading, writing and permissions for articles. */
import { describe, expect, it } from "vitest";
import {
  alerts,
  articles,
  Client,
  expectUntouched,
  newArticle,
  newUser,
  unique,
  useDatabase,
  users,
} from "../support/client.ts";

useDatabase();

describe("reading", () => {
  it("lists articles on the home page", async () => {
    const article = await newArticle((await newUser()).client);
    const home = await new Client().get("/");
    expect(home.text).toContain(
      `<a href="/articles/${article.id}">${article.title}</a>`
    );
  });

  it("shows the author, with edit and delete only to them", async () => {
    const { client, username } = await newUser();
    const article = await newArticle(client);
    const url = `/articles/${article.id}`;

    const own = (await client.get(url)).text;
    expect(own).toContain(`Written by ${username}`);
    expect(own).toContain(`/articles/edit/${article.id}`);
    expect(own).toContain("delete-article");

    for (const reader of [new Client(), (await newUser()).client]) {
      const page = (await reader.get(url)).text;
      expect(page).not.toContain("/articles/edit/");
      expect(page).not.toContain("delete-article");
    }
  });

  it("shows Unknown when the author no longer exists", async () => {
    const { client, username } = await newUser();
    const article = await newArticle(client);
    await users().deleteOne({ username });
    const page = await new Client().get(`/articles/${article.id}`);
    expect(page.text).toContain("Written by Unknown");
  });

  // User text must be shown as text, never run as HTML
  it("escapes HTML in titles", async () => {
    const { client } = await newUser();
    const title = `<script>alert(1)</script> "${unique("q")}"`;
    const article = await newArticle(client, title);

    for (const url of ["/", `/articles/${article.id}`]) {
      const page = (await client.get(url)).text;
      expect(page).not.toContain("<script>alert(1)");
      expect(page).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    }
  });

  it("answers 404 for unknown ids", async () => {
    const { client } = await newUser();
    for (const id of ["nonexistent", "000000000000000000000000"]) {
      expect((await client.get(`/articles/${id}`)).status).toBe(404);
      expect((await client.get(`/articles/edit/${id}`)).status).toBe(404);
      expect((await client.delete(`/articles/${id}`)).status).toBe(404);
    }
  });
});

describe("writing", () => {
  it("keeps the logged in navbar when showing validation errors", async () => {
    const { client } = await newUser();
    const res = await client.post("/articles/add", { title: "", body: "" });
    expect(alerts(res.text)).toEqual([
      "danger: Title is required!",
      "danger: Body is required!",
    ]);
    expect(res.text).toContain(">Logout<");
  });

  it("re-shows an invalid edit with the typed text, unsaved", async () => {
    const { client } = await newUser();
    const article = await newArticle(client);
    const res = await client.post(`/articles/edit/${article.id}`, {
      title: "",
      body: "typed text",
    });
    expect(alerts(res.text)).toEqual(["danger: Title is required!"]);
    expect(res.text).toContain(">typed text</textarea>");
    await expectUntouched(article);
  });

  it("lets the author edit, without changing the author", async () => {
    const { client } = await newUser();
    const article = await newArticle(client);
    const title = unique("edited");

    await client.post(`/articles/edit/${article.id}`, {
      title,
      body: "changed",
      // A forged field that the server must ignore
      author: "000000000000000000000000",
    });
    expect(await client.alerts("/")).toEqual(["success: Article updated"]);
    const saved = await articles().findOne({ title });
    expect(saved).toMatchObject({ body: "changed", author: article.author });
  });

  it("lets the author delete", async () => {
    const { client } = await newUser();
    const article = await newArticle(client);
    const page = await client.get(`/articles/${article.id}`);
    const token = page.text.match(/data-csrf="([0-9a-f]{64})"/)?.[1];
    expect(token, "no delete button on the author's page").toBeTruthy();

    const res = await client.delete(`/articles/${article.id}`, token);
    expect(res.status).toBe(200);
    expect(await client.alerts("/")).toEqual(["success: Article deleted"]);
    expect(await articles().countDocuments({ title: article.title })).toBe(0);
  });
});

describe("authorization", () => {
  it("sends logged out visitors to the login page", async () => {
    const article = await newArticle((await newUser()).client);
    const visitor = new Client();
    const fields = { title: unique("visitor"), body: "changed" };
    const edit = `/articles/edit/${article.id}`;

    for (const url of ["/articles/add", edit]) {
      expect((await visitor.get(url)).location).toBe("/users/login");
      expect((await visitor.post(url, fields)).location).toBe("/users/login");
    }
    expect((await visitor.delete(`/articles/${article.id}`)).status).toBe(401);
    expect(await articles().countDocuments({ title: fields.title })).toBe(0);
    await expectUntouched(article);
  });

  it("refuses changes to another user's article", async () => {
    const article = await newArticle((await newUser()).client);
    const { client } = await newUser();
    const url = `/articles/edit/${article.id}`;

    expect((await client.get(url)).location).toBe("/");
    expect(await client.alerts("/")).toEqual(["danger: Not authorized!"]);
    const edit = await client.post(url, { title: "x", body: "changed" });
    expect(edit.location).toBe("/");
    expect((await client.delete(`/articles/${article.id}`)).status).toBe(403);
    await expectUntouched(article);
  });
});
