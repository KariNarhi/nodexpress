/** @file Runs once after all browser tests. */
import mongoose from "mongoose";
import { BROWSER_DATABASE } from "../support/databases.ts";

/** Drops the browser tests' database. */
export default async function teardown() {
  await mongoose.connect(BROWSER_DATABASE);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
