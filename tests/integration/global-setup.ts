/** @file Runs once around all integration test files. */
import mongoose from "mongoose";
import type { TestProject } from "vitest/node";
import { INTEGRATION_DATABASE } from "../support/databases.ts";
import { freePort, startServer } from "../support/server.ts";

// Types the value passed to the tests with provide() and inject()
declare module "vitest" {
  interface ProvidedContext {
    baseUrl: string;
  }
}

/** Empties the test database. Fails quickly if MongoDB is not running. */
async function dropDatabase() {
  await mongoose.connect(INTEGRATION_DATABASE, {
    serverSelectionTimeoutMS: 3000,
  });
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

/**
 * Starts one app server for all integration test files.
 *
 * @param project - Used to hand the server's address to the tests
 * @returns Teardown that stops the server and drops the database
 */
export default async function setup(project: TestProject) {
  await dropDatabase();
  const port = await freePort();
  const server = await startServer(port, INTEGRATION_DATABASE);
  project.provide("baseUrl", `http://localhost:${port}`);

  return async () => {
    server.kill();
    await dropDatabase();
  };
}
